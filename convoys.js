"use strict";

// Haltes choisies dans les intervalles de sol continu, loin des portes,
// ateliers et personnes à qui remettre un objet. L'abscisse est le milieu
// entre l'essieu et l'animal, jamais le bord de l'image du convoi.
window.KageConvoys = (() => {
  const stops = {
    "kai-forest-pass": [2928, 1, "Tama", "Simples de Kai", "Les blessés du sanctuaire attendent ces herbes."],
    "forest-abandoned-camp": [202, -1, "Jinbei", "Fagots de cèdre", "Le camp aura du bois sec pour la nuit."],
    "forest-root-sanctuary": [235, -1, "Sae", "Offrandes du torrent", "Nous rallumerons la première lanterne."],
    "shigure-bamboo-grove": [826, 1, "Aki", "Flûtes de Shigure", "Il revient toujours au son du roseau."],
    "bamboo-hollow-path": [1506, 1, "Nobu", "Tiges creuses", "Ce petit voleur connaît tous les sentiers."],
    "bamboo-moon-clearing": [420, -1, "Tomo", "Paniers de lune", "Je lui réserverai une place dans le panier."],
    "tsuru-rice-fields": [830, -1, "Tetsu", "Riz de printemps", "Chaque grain compte cette année."],
    "fields-drowned-paddies": [1344, 1, "Yuki", "Semences de la digue", "La roue ne s'enfonce plus."],
    "fields-mill-road": [568, -1, "Haru", "Farine du moulin", "Le four du village ne refroidira pas."],
    "fields-burning-granary": [1832, 1, "Suzu", "Réserve des granges", "Ce riz a échappé aux flammes."],
    "kurokawa-main-street": [1464, -1, "Mina", "Lampions de la fête", "La rue retrouvera ses couleurs."],
    "kurokawa-back-street": [1020, -1, "Rei", "Huile des puits", "Le veilleur saura où descendre."],
    "kurokawa-market-east": [1750, 1, "Hiro", "Lumières du marché", "Les étals resteront ouverts ce soir."],
    "city-castle-approach": [2248, -1, "Chiyo", "Feux de guet", "Le rempart verra notre signal."],
    "castle-lower-court": [2044, 1, "Benji", "Ordres du clan", "Les recrues rentreront chez elles."],
    "castle-residence": [1940, 1, "Reika", "Lettres du palais", "Le sceau de ma mère est intact."],
    "castle-armory": [1428, -1, "Isamu", "Registre des lames", "Il manquait le nom du dernier forgeron."],
    "castle-donjon": [1620, 1, "Masa", "Copies du donjon", "Nous cacherons ces pages sous le plancher."],
    "castle-yomi-rift": [1648, -1, "Senji", "Carte des failles", "La route est plus ancienne que le château."],
    "tokyo-contemporary-rift": [2068, 1, "Mari", "Trousse de secours", "Le dispensaire ouvre dans une heure."],
    "modern-subway-station": [1728, -1, "Shin", "Kits du dernier train", "Le dernier quai sert encore de refuge."],
    "modern-quarantine-hospital": [1972, 1, "Yū", "Brancards de garde", "L'aile nord peut rouvrir."],
    "modern-metropolitan-lab": [2894, -1, "Asa", "Coffres réfrigérés", "Les traitements resteront au frais."],
    "neo-edo-cyber-rift": [586, 1, "Kuro", "Fragments du réseau", "Les premiers souvenirs viennent de passer."],
    "cyber-neon-market": [2424, -1, "Mei", "Néons de rechange", "Les enseignes retrouvent leurs noms."],
    "cyber-maglev-ruins": [2574, 1, "Haku", "Piles du maglev", "La rame émet de nouveau."],
    "cyber-yomi-datacenter": [365, -1, "Mio-7", "Archives mobiles", "Le double des données est intact."],
    "cyber-shogun-core": [2804, 1, "Sora", "Dernière sauvegarde", "Leurs voix ont franchi le cœur."],
  };
  const incidents = [
    null, "Monture effrayée", "Chaton en fuite", "Charge renversée", "Lanternes éteintes",
    "Sceau perdu", "Frein grippé", "Balise errante",
  ];
  const skins = ["", "cheval", "cerf", "bœuf", "âne", "cheval", "akita", "chien mécanique"];
  const key = id => "convoy:" + id;
  const payment = 20;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function journal(id, decisions) {
    const row = stops[id];
    if (!row) return;
    return { name: row[2], goods: row[3], state: decisions[key(id)] || "waiting" };
  }

  function create(area, doors) {
    const row = stops[area?.id];
    if (!row) return;
    const [halt, direction, name, goods, thanks] = row;
    const act = area.actOrder;
    const ground = area.groundSegments.find(a => a.y === 300 && a.x <= halt && a.x + a.w >= halt);
    if (!ground) return;
    let left = ground.x + 98, right = ground.x + ground.w - 98;
    for (const door of doors) {
      if (door.collision !== "solidDoor") continue;
      const room = 94 + (door.blockWidth || 28) / 2;
      if (door.x < halt) left = Math.max(left, door.x + room);
      else right = Math.min(right, door.x - room);
    }
    const saved = window.KageSave?.load?.()?.decisions?.[key(area.id)];
    const phase = ["safe", "started", "loaded"].includes(saved) ? saved : "arriving";
    const start = clamp(halt - direction * 225, left, right);
    return { id: area.id, halt, start, left, right, direction, name, goods, thanks, act, phase,
      x: phase === "arriving" ? start : halt, incident: incidents[act],
      clock: 0, stride: 0, wait: 0, moving: false, still: false, scare: 0, effort: 0 };
  }

  function offset(c) {
    if (c.phase === "halt") return 0;
    const loaded = c.phase === "loaded";
    switch (c.act) {
      case 1: return 27;
      case 2: return c.still ? -26 : Math.round(Math.sin(c.clock * 1.22) * 34);
      case 3: return loaded ? 17 : -34;
      case 4: return loaded ? 35 : -32;
      case 5: return loaded ? 35 : -36;
      case 6: return loaded ? 32 : -32;
      case 7: return loaded ? -30 : c.still ? 26 : Math.round(Math.sin(c.clock * 1.65) * 36);
      default: return 0;
    }
  }

  function target(c) {
    return c.halt + offset(c) * c.direction;
  }

  function walk(c, goal, speed, dt) {
    const dx = clamp(goal - c.x, -dt * speed, dt * speed);
    c.x += dx;
    c.moving = Math.abs(dx) > 0;
    c.stride += Math.abs(dx);
  }

  function tick(c, dt, player, alarm, reduced, cue) {
    c.still = reduced;
    c.moving = false;
    c.wait = Math.max(0, c.wait - dt);
    if (!reduced) c.clock += dt;
    c.scare = alarm ? 1.15 : Math.max(0, c.scare - dt);
    if (c.phase === "safe") {
      // Après la remise en route les mêmes voyageurs continuent leur
      // tournée, sans nouvelle récompense à chaque passage.
      if (c.wait || c.scare || reduced) return;
      const end = c.direction > 0 ? c.right : c.left;
      walk(c, end, c.act >= 6 ? 55 : 36, dt);
      if (c.x === end) {
        c.direction *= -1;
        c.wait = 2.8;
      }
    } else if (c.phase === "arriving") {
      const near = Math.abs(player.x + player.w / 2 - c.halt);
      if (near > 445) return;
      if (reduced) c.x = c.halt;
      else if (!c.scare) walk(c, c.halt, 62, dt);
      if (c.x === c.halt) {
        c.phase = "halt";
        if (!alarm) cue("playObjectiveCue", "convoy-arrival", { pan: clamp((c.x - player.x) / 320, -1, 1) });
      }
    } else if (c.phase === "started" && c.act === 1) {
      const calm = !c.scare && Math.abs(player.vx) < 4 && player.grounded
        && Math.abs(target(c) - player.x - player.w / 2) <= 17;
      c.effort = calm ? Math.min(1, c.effort + dt * 0.9) : 0;
    }
  }

  function prompt(c, px) {
    if (c.phase === "halt") return "E · Aider " + c.name;
    const loaded = c.phase === "loaded";
    const dx = target(c) - px;
    const instruction = [
      null, "Rassurer la monture", "Recueillir le chaton", loaded ? "Arrimer le sac" : "Soulever le sac",
      loaded ? "Transmettre la flamme" : "Prendre une braise", loaded ? "Remettre le sceau" : "Ramasser le sceau",
      loaded ? "Desserrer le frein" : "Caler la roue", loaded ? "Insérer le module" : "Capter la balise",
    ][c.act];
    if (Math.abs(dx) > 17) return (dx < 0 ? "◂ " : "▸ ") + instruction;
    if (c.act === 1 && !c.still && c.effort < 1) return "Rester immobile un instant";
    return "E · " + instruction;
  }

  function help(c, px, cue, announce) {
    const profile = window.KageSave.load();
    const id = key(c.id);
    const prev = profile.decisions[id];
    if (prev === "safe" || (prev || "halt") !== c.phase) return;
    if (c.phase === "halt") {
      c.phase = "started";
    } else {
      if (Math.abs(target(c) - px) > 17 || (c.act === 1 && !c.still && c.effort < 1)) return;
      if (c.act >= 3 && c.phase === "started") {
        c.phase = "loaded";
        cue("playPickup");
      } else {
        if (profile.currencies.mon + payment > window.KageSave.currencyLimits.mon) {
          announce("Bourse pleine · Le convoi attendra");
          return;
        }
        profile.currencies.mon += payment;
        c.phase = "safe";
        c.wait = 1.35;
        cue("playObjectiveCue", "convoy-leave", { pan: clamp((c.x - px) / 320, -1, 1) });
        announce(c.name + " · " + c.thanks + " +" + payment + " mon");
      }
    }
    profile.decisions[id] = c.phase;
    window.KageSave.save(profile);
  }

  const ink = "#151425", leather = "#602c26", gold = "#ffc777", rim = "#fff2bc";
  const cloth = ["", "#277565", "#764884", "#a14c23", "#b93433", "#435fa2", "#308697", "#694099"];
  const thread = ["", "#8ff1b8", "#ecc5ff", "#ffcb6b", "#ffad69", "#c5e1ff", "#96fbf8", "#ff85dc"];
  const coats = [null,
    ["#381f28", "#71392e", "#a95c32", "#d9864d", "#ffe4b1"],
    ["#48282b", "#8f4735", "#b86736", "#eaa461", "#ffedc8"],
    ["#211a29", "#3b2932", "#634234", "#90604b", "#e4bd8e"],
    ["#272232", "#494358", "#796677", "#aa9087", "#eddac3"],
    ["#3d3347", "#655771", "#9d8b8b", "#decbb1", "#fff4d9"],
    ["#403040", "#9b5846", "#d8803e", "#f7b76b", "#fff2d6"],
    ["#1d1b3d", "#37355a", "#565c8f", "#a2b9dc", "#6efff7"],
  ];

  // Même grille de demi-pixels que celle des voyageurs. Les pattes arrière
  // et avant ont des articulations inversées, à appui fixe durant le pas.
  function draw(c, ctx, box, traveller, cat, era, floor) {
    const act = c.act, t = c.clock, step = c.stride;
    const walking = c.moving, danger = !c.still && c.scare > 0;
    const modern = act > 5, cyber = act === 7;
    const fabric = cloth[act], bright = thread[act];
    const alive = c.phase === "safe" || c.phase === "arriving";
    const secured = c.phase === "safe";
    const [deep, low, fur, high, pale] = coats[act];

    function line(x, y, X, Y, tone, w = 1) {
      const n = Math.ceil(Math.max(Math.abs(x - X), Math.abs(y - Y))) || 1;
      const r = (w - 1) / 2;
      for (let i = 0; i <= n; i++) box(x - r + (X - x) * i / n, y - r + (Y - y) * i / n, w, w, tone);
    }
    function oval(x, y, a, b, tone) {
      for (let i = -b; i <= b; i++) {
        const half = Math.max(1, Math.round(a * Math.sqrt(1 - (i / (b + 0.32)) ** 2)));
        box(x - half, y + i, 2 * half, 1, tone);
      }
    }
    function pin(x, y, color = gold) {
      box(x - 2, y - 2, 5, 5, ink);
      box(x - 1, y - 1, 3, 3, color);
      box(x, y, 1, 1, ink);
    }
    function strap(x, y, X, Y) {
      line(x, y, X, Y, ink, 4);
      line(x, y, X, Y, leather, 2);
      line(x, y, X, Y, "#d29453");
    }
    function crate(x, y) {
      box(x - 9, y - 11, 18, 12, ink);
      box(x - 8, y - 10, 16, 10, modern ? "#62728f" : "#b37140");
      for (let i = -8; i < 9; i += 4) box(x + i, y - 10, 1, 10, deep);
      box(x - 8, y - 10, 16, 1, gold);
      box(x - 9, y - 6, 18, 2, fabric);
      box(x - 2, y - 7, 4, 4, bright);
    }
    function lamp(x, y, lit) {
      box(x - 1, y - 10, 2, 6, ink);
      oval(x, y, 6, 7, ink);
      oval(x, y, 5, 6, lit ? "#dc4430" : "#603244");
      if (lit) oval(x, y, 3, 5, "#ffb349");
      for (let i = -3; i <= 3; i += 3) box(x - 5, y + i, 10, 1, "#953232");
      box(x - 1, y - 4, 2, 8, lit ? "#fff7b5" : "#ab7863");
      box(x - 1, y + 7, 2, 5, fabric);
    }

    ctx.save();
    const axleX = Math.round(c.x * 2) / 2;
    ctx.translate(axleX, floor);
    ctx.scale(c.direction, 1);
    oval(-34, -1, 35, 2, "#11091d82");
    oval(23, -1, 27, 2, "#11091d7a");
    const cycle = modern ? 18 : act === 3 ? 22 : 24;
    const travel = step + (axleX - c.x) * c.direction;
    const bounce = walking ? Math.abs(Math.sin(travel * 2 * Math.PI / cycle)) * 1.6 : Math.sin(t * 2.4) * 0.5;
    const y = -29 + bounce + (modern ? 9 : 0) + (danger ? 3 : 0);
    const ox = act === 3;
    const saddle = ox ? 12 : modern ? 6 : 9;
    const leg = (side, front) => {
      // Pendant l’appui, chaque pixel d’avancée est compensé au sabot.
      // La patte ne repart vers l’avant que pendant la suspension.
      const phase = (travel + cycle * ((front > 0 ? 0.68 : 0) + (side < 0 ? 0.5 : 0))) % cycle;
      const contact = 0.6 * cycle;
      const swing = Math.max(0, (phase - contact) / (cycle - contact));
      const hip = 22 + front * 12 + side * 2;
      const stretch = !walking ? front * (danger ? 5 : 1)
        : swing ? -contact * 0.5 * Math.cos(Math.PI * swing) : contact * 0.5 - phase;
      const lift = walking ? Math.sin(Math.PI * swing) * (modern ? 4 : 6) : 0;
      const foot = hip + stretch;
      const knee = hip + stretch / 2 + front * (ox ? 2 : 3.5) + lift * front * 0.4;
      const h = Math.round(y * 0.41 - lift * 0.52);
      const mid = side < 0 ? deep : low;
      line(hip, y + 2, knee, h, ink, ox ? 8 : 6);
      line(hip, y + 2, knee, h, mid, ox ? 6 : 4);
      line(knee, h, foot, -3 - lift, ink, 4);
      line(knee, h, foot, -3 - lift, side < 0 ? deep : pale, 2);
      box(foot - 2, -3 - lift, 6, 3, ink);
      box(foot + 1, -3 - lift, 2, 1, side < 0 ? low : high);
      if (cyber) pin(knee, h, bright);
    };
    leg(-1, -1);
    leg(-1, 1);
    for (let i = 0; i < 15; i++) {
      const x = 6 - Math.sin(Math.PI * i / 18) * 6 - i * (0.32 + Math.sin(t * 3) * 0.14);
      const dy = modern ? y - Math.sin(i / 5) * 10 : y + i - 4;
      box(x - 1, dy - 1, ox ? 3 : 5, 4, ink);
      box(x, dy, ox ? 1 : 3, 2, modern ? pale : low);
    }
    oval(22, y, 22, saddle + 2, ink);
    oval(22, y, 21, saddle + 1, low);
    oval(22, y - 2, 21, saddle - 1, fur);
    oval(13, y - 2, 10, saddle - 2, high);
    box(16, y + saddle - 2, 16, 2, modern || act === 2 ? pale : fur);
    leg(1, -1);
    leg(1, 1);
    for (const x of [11, 34]) {
      oval(x, y + 1, 7, saddle - 1, fur);
      line(x + 4, y - 2, x + 3, y + 4, high, 2);
    }
    if (act === 2) for (let i = 0; i < 8; i++) box(6 + i * 2, y - 6 + i % 3 * 2, 1.5, 1, pale);

    // Les rênes se terminent au mors mobile et dans la main du convoyeur.
    const nod = Math.sin(t * 2.4) * 1.3 + (danger ? -4 : c.phase === "started" && act === 1 ? -2 : 0);
    const head = y - (ox ? 7 : modern ? 10 : 16) + nod;
    const neck = ox ? 14 : modern ? 9 : 11;
    line(34, y - 2, 40, head, ink, neck + 2);
    line(34, y - 2, 40, head, fur, neck);
    line(37, y - 1, 43, head, high, 3);
    if (!modern && !ox) {
      for (let i = 0; i < 7; i++) box(27 + i, y - i * 2 - 9 + nod, 6, 5, deep);
    }
    // Oreilles, cornes de buffle ou ramure du cerf.
    for (const sign of [-1, 1]) {
      const tip = 41 + sign * (act === 4 ? 6 : 4);
      const top = head - (act === 4 ? 15 : 10);
      line(41 + sign * 2, head - 3, tip, top, ink, 4);
      line(41 + sign * 2, head - 3, tip, top + 1, high, 2);
      if (ox || act === 2) {
        const horn = 42 + sign * 11;
        line(42 + sign * 3, head - 4, horn, head - 8, pale, 3);
        line(horn, head - 8, horn + 2 * sign, head - 14, pale, 2);
        if (!ox) {
          line(horn, head - 9, horn - sign * 4, head - 17, gold, 2);
          line(horn + sign, head - 11, horn + sign * 6, head - 15, gold);
        }
      }
    }
    oval(43, head, ox ? 10 : 8, ox ? 8 : 7, ink);
    oval(43, head, ox ? 9 : 7, ox ? 7 : 6, fur);
    oval(46, head, 4, 5, high);
    oval(50, head + 4, 6, 4, ink);
    oval(50, head + 4, 5, 3, modern ? pale : low);
    box(53, head + 2, 2, 2, ink);
    box(45, head - 2, cyber ? 6 : 3, 2, cyber ? pale : ink);
    box(46, head - 2, 1, 1, rim);
    if (ox || !modern) {
      line(39, head - 4, 43, head + 4, leather, 2);
      line(43, head + 4, 51, head + 6, gold);
    }
    // Le tapis chevauche le dos. Les sangles passent derrière le timon.
    box(12, y - saddle - 2, 16, saddle + 6, ink);
    box(13, y - saddle - 1, 14, saddle + 4, fabric);
    box(14, y, 12, 2, bright);
    pin(20, y - 3, bright);
    strap(28, y - saddle + 1, 30, y + saddle - 1);
    strap(31, y + 4, 41, y - 3);
    const collar = y + 1;
    const axle = modern ? -13 : -16;
    strap(-34, axle - 4, 30, collar);
    pin(30, collar, bright);

    const facing = walking ? 1 : -1;
    const handler = 78;
    function holdRein(gripX, gripY) {
      const start = (50 - handler) * facing;
      const length = Math.ceil(Math.hypot(gripX - start, gripY - head - 6)) + 4;
      for (let i = 0; i <= length; i++) {
        const u = i / length;
        const x = start + (gripX - start) * u;
        const dy = head + 6 + (gripY - head - 6) * u + 16 * u * (1 - u);
        box(x - 1, dy - 0.5, 2, 2, ink);
        box(x - 1, dy - 0.5, 2, 1, gold);
      }
    }
    ctx.save();
    ctx.translate(handler, 0);
    ctx.scale(facing, 1);
    traveller({ kind: modern ? "commuter" : "farmer", walking, stride: step,
      time: t, lift: danger ? 1 : 0, task: walking || danger ? null : "work",
      convoyRobe: [fabric, bright], holdRein }, era);
    ctx.restore();
    pin(50, head + 6);

    // Plancher, chargement, ferrures et roue au premier plan.
    const bed = axle - 6;
    box(-62, bed, 56, 9, ink);
    box(-61, bed + 1, 54, 6, modern ? "#484261" : "#8a452e");
    box(-61, bed + 1, 54, 1, gold);
    for (let x = -59; x < -5; x += 7) box(x, bed + 4, 2, 2, gold);
    if (modern) {
      box(-58, bed - 28, 48, 29, ink);
      box(-56, bed - 26, 44, 24, "#4e5275");
      box(-53, bed - 24, 38, 21, cyber ? "#24194a" : "#d4d7c8");
      if (cyber) {
        for (let i = 0; i < 7; i++) {
          const h = 3 + Math.round(13 * (0.5 + 0.5 * Math.sin(t * 2 + i * 0.7)));
          box(-50 + i * 5, bed - 5 - h, 3, h, i % 2 ? bright : pale);
        }
      } else {
        box(-37, bed - 22, 6, 17, "#ba2535");
        box(-43, bed - 17, 18, 6, "#ba2535");
      }
      box(-57, bed - 29, 46, 3, bright);
      for (const x of [-59, -14]) box(x, bed - 20, 5, 10, bright);
    } else {
      for (let x = -57; x <= -13; x += 39) line(x, bed, x, bed - 34, "#95502c", 3);
      if (act === 3) {
        for (const [x, dy] of [[-47, -6], [-26, -6], [-36, -17]]) {
          if (!alive && dy < -10) continue;
          oval(x, bed + dy, 11, 6, ink);
          oval(x, bed + dy, 10, 5, "#d49853");
          for (let i = -6; i <= 6; i += 6) line(x + i, bed + dy - 5, x + i, bed + dy + 5, leather);
        }
      } else {
        crate(-46, bed - 1);
        crate(-25, bed - 1);
        crate(-35, bed - 13);
        if (act === 1) for (let j = 0; j < 11; j++) {
          line(-49, bed - 10, -55 + j, bed - 18 - 2 * (j % 4), j % 2 ? "#527e45" : "#9bc16e", 2);
        }
      }
      for (let i = 0; i < 9; i++) {
        const half = 17 + Math.round(11 * Math.sqrt(i / 8));
        box(-35 - half, bed - 37 + i, 2 * half, 2, ink);
        box(-34 - half, bed - 37 + i, 2 * half - 2, 1, i % 4 ? fabric : bright);
      }
      for (let i = 0; i < 8; i++) {
        const h = Math.round(Math.sin(t * 4 + i)) + 5;
        box(-61 + i * 7, bed - 28, 6, h, fabric);
        box(-61 + i * 7, bed - 28 + h, 6, 1, bright);
      }
      lamp(-59, bed - 19, act !== 4 || alive || c.phase === "loaded");
      if (act === 4) lamp(-10, bed - 19, alive);
    }
    for (const x of modern ? [-51, -19] : [-34]) {
      const r = -axle - 1;
      oval(x, axle, r, r, ink);
      oval(x, axle, r - 2, r - 2, modern ? "#5d587d" : "#aa683a");
      oval(x, axle, r - 4, r - 4, deep);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4 + step / r;
        line(x, axle, x + Math.cos(a) * (r - 3), axle + Math.sin(a) * (r - 3), modern ? bright : "#dc9957", 2);
      }
      pin(x, axle, bright);
    }
    if (act === 2 && !alive) {
      ctx.save();
      ctx.translate(offset(c), 0);
      ctx.scale(Math.cos(t * 1.22) < 0 ? -0.8 : 0.8, 0.8);
      cat({ kind: "cat", lift: danger ? 1 : 0, time: t, walking: !c.still, stride: t * 38 });
      ctx.restore();
    }
    if (act === 3 && !alive && c.phase !== "loaded") crate(-39, 0);
    if (act === 5 && !alive && c.phase !== "loaded") {
      box(-42, -6, 14, 6, "#ffe9ad");
      box(-37, -6, 4, 6, "#ae263d");
    }
    if (act === 7 && !alive && c.phase !== "loaded") {
      const scan = offset(c);
      box(scan - 1, -69, 3, 67, "#86fff044");
      oval(scan, -69, 8, 5, ink);
      oval(scan, -69, 6, 3, pale);
      box(scan - 4, -70, 8, 2, fabric);
    }
    ctx.restore();
  }

  function marker(c, ctx, cam, floor, px, show, control) {
    if (c.phase === "safe" || c.scare || c.phase === "arriving") return;
    const sx = c.halt - cam;
    if (sx < -5 || sx > 645) return;
    const x = Math.round(target(c) - cam);
    const y = floor - 78;
    ctx.save();
    ctx.fillStyle = "#120c20";
    ctx.fillRect(x - 6, y - 6, 13, 13);
    ctx.fillStyle = "#ffd077";
    ctx.fillRect(x - 4, y - 3, 9, 6);
    ctx.fillRect(x - 4, y + 4, 2, 1);
    ctx.fillRect(x + 2, y + 4, 2, 1);
    if (show) {
      const align = clamp(sx, 103, 537);
      if (c.phase !== "halt") {
        ctx.fillStyle = "#ffcc7b";
        ctx.fillRect(x - 16, floor - 2, 33, 2);
        ctx.fillRect(x - 16, floor - 6, 2, 5);
        ctx.fillRect(x + 15, floor - 6, 2, 5);
        if (c.act === 1 && !c.still) {
          ctx.fillStyle = "#86ffe2";
          ctx.fillRect(x - 16, floor - 4, 33 * c.effort, 2);
        }
      }
      ctx.fillStyle = "#100d20f5";
      ctx.fillRect(align - 100, y - 48, 200, 39);
      ctx.fillStyle = thread[c.act];
      ctx.textAlign = "center";
      ctx.font = "bold 10px monospace";
      ctx.fillText((c.phase === "halt" ? c.goods : c.incident).toUpperCase(), align, y - 34, 186);
      ctx.fillStyle = "#fff4d9";
      ctx.fillText(control(prompt(c, px)), align, y - 18, 188);
    }
    ctx.restore();
  }

  function state(c) {
    return { id: c.id, x: c.x, phase: c.phase, halt: c.halt, target: target(c),
      left: c.left, right: c.right, danger: c.scare > 0, name: c.name, incident: c.incident,
      goods: c.goods, mount: skins[c.act], effort: c.effort };
  }
  return Object.freeze({ create, journal, tick, draw, prompt, help, marker, state });
})();
