/*
 * Intérieurs latéraux des relais. Le seuil, les deux niveaux et la réserve
 * ont leur propre simulation. La rue garde ses coordonnées et ses projectiles.
 */
(function () {
  "use strict";
  const LOW = 292, HIGH = 173, DOOR = 78, END = 1038;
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

  function record(id, profile) {
    const [title, token] = NAMES[index(id)];
    const { visited, open, prize, service } = profile.decisions?.[mark(id)] || {};
    return { title, token, visited, open, prize, service };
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
    const left = Boolean(i % 2);
    const lift = left ? 193 : 492;
    const desk = left ? 414 : 241;
    const glyphs = left ? [296, 403, 505] : [123, 236, 344];
    const route = [0, 1, 2].map(n => (i + (i % 5 < 3 ? n : 2 * n)) % 3);
    if (!type) route.pop();
    const room = {
      ...record(id, window.KageSave.load()), id, kind, i, era, type, prop, lift, desk, glyphs,
      route, step: 0, lights: [1, 4, 5, 2][i % 4], transition: null, clock: 0, motion: 0,
      toast: "", timer: 0, camera: 0, coyote: 0, jump: 0,
      player: { w: player.w, h: player.h, x: DOOR + 29 - player.w / 2, y: LOW - player.h,
        grounded: true, vx: 0, vy: 0, facing: 1, walkDistance: 0 },
    };
    room.panel = room.open ? 1 : 0;
    if (!room.visited) store(room, "visited");
    return room;
  }

  function setMessage(room, text, duration = 2.8) {
    room.toast = text;
    room.timer = duration;
  }

  function upper(room) {
    return room.player.y + room.player.h <= HIGH + 1;
  }

  function nearest(room) {
    const { player: p, service, kind, lift, desk, type } = room;
    if (!p.grounded || room.transition) return null;
    const near = (x, reach = 33) => Math.abs(p.x + p.w / 2 - x) <= reach;
    const up = upper(room);
    if (near(lift, 37)) {
      const motion = ["Échelle", "Ascenseur", "Transfert"][type];
      return { key: "lift", x: lift, label: motion + (up ? " · descendre" : " · monter") };
    }
    if (!up) {
      if (near(DOOR, 42)) return { key: "exit", x: DOOR, label: "Sortir dans la rue" };
      if (near(desk, 46)) return { key: "service", x: desk, label: service ? "Examiner le comptoir" : SERVICES[kind] };
    } else {
      if (!room.open) {
        const n = room.glyphs.findIndex(x => near(x, 39));
        if (n >= 0) return { key: "seal", x: room.glyphs[n], n, label: type === 1 ? "Basculer le relais " + (n + 1) : "Activer · " + SYMBOLS[n] };
      }
      if (near(861, 43)) return { key: "prize", x: 861, label: room.prize ? room.token : "Ouvrir le coffret" };
      if (near(973, 40)) return { key: "exit", x: 973, label: "Raccourci vers la rue" };
    }
    return null;
  }

  function instruction(room) {
    if (room.transition) return room.transition.up ? "Montée à l’étage" : "Retour au rez-de-chaussée";
    if (room.prize) return "Souvenir obtenu · " + room.token;
    if (room.open) {
      if (room.player.x > 715 && upper(room)) return "Réserve · Fouille le coffre";
      if (room.player.x > 585 && !upper(room)) return "Reviens à gauche pour remonter";
      return upper(room) ? "Passage à droite · Saute la brèche jusqu’au coffre" : "Rejoins le passage à l’étage";
    }
    if (!upper(room)) return ["Monte à l’échelle", "Prends l’ascenseur", "Emprunte le portique"][room.type] + " · Étage";
    if (room.type === 1) return "Allume les trois voyants · Chaque bouton inverse ses voisins et lui-même";
    return KEYS[room.type] + " · " + room.route.map((n, i) => (i < room.step ? "✓ " : "") + SYMBOLS[n]).join(" → ");
  }

  function interact(room, game, play, persist) {
    if (room.transition) return;
    const at = nearest(room);
    if (!at) {
      setMessage(room, instruction(room), 1.6);
      return;
    }
    if (at.key === "exit") return true;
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
        purse.mon -= 12;
        purse.yomogi++;
      }
      if (room.kind === 2) purse.mon += 8;
      if (room.kind === 3) purse.tamahagane++;
      setMessage(room, ["Repas partagé · " + Math.ceil(game.health) + " PV", "Yomogi +1 · Bourse " + purse.mon + " mon", "Réserve · +8 mon", "Atelier · +1 tamahagane"][room.kind]);
    } else {
      purse.mon += 12;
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
    const t = room.transition;
    if (t) {
      t.age += dt;
      const progress = Math.min(1, t.age / t.duration);
      const u = room.type === 2 ? Number(progress > 0.5) : progress * progress * (3 - 2 * progress);
      p.x = t.startX + (room.lift - p.w / 2 - t.startX) * Math.min(1, progress * 5);
      p.y = LOW - (LOW - HIGH) * (t.up ? u : 1 - u) - p.h;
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
      p.x = clamp(p.x + p.vx * dt, 28, (room.panel === 1 ? END - 28 : 573) - p.w);
      const x = p.x + p.w / 2;
      if (p.grounded) {
        const prev = p.walkDistance;
        p.walkDistance += Math.abs(p.x - before);
        if (Math.floor(prev / 39) !== Math.floor(p.walkDistance / 39)) play("playFootstep", room.type ? "metal" : "wood");
      }
      p.vy += 590 * dt;
      p.y += p.vy * dt;
      p.grounded = false;
      const floor = foot <= HIGH && (x <= 674 || x >= 729) ? HIGH : LOW;
      if (p.y + p.h >= floor) {
        if (p.vy > 90) play("playLanding", room.type ? "metal" : "wood", 0.5);
        p.y = floor - p.h;
        p.vy = 0;
        p.grounded = true;
      }
    }
    room.camera = Math.round(clamp(p.x + p.w / 2 - 339, 0, room.open ? END - 640 : 0));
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
  function draw(room, ctx, props, hero, inhabitant, prompt) {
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
      const x = lift;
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
          box(x + sign * 18 - 3, HIGH - 33, 7, 152, night);
          box(x + sign * 18 - 2, HIGH - 33, 5, 152, trim);
          box(x + sign * 18 - 2, HIGH - 33, 1, 152, edge);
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
      const y = HIGH - 39;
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

    ctx.save();
    ctx.translate(-camera, 0);
    rect(0, 0, END, 360, night, "#05060b");
    rect(16, 52, END - 32, 240, wall, trim);
    for (let x = 18; x < END - 17; x += 16) {
      if (!front(x, 20)) continue;
      box(x, 52, 1, 240, "#08081955");
      box(x + 1, 52, 1, 240, "#fcd79a0c");
      for (let j = 0; j < 6; j++) {
        const y = 55 + (x * 37 + j * 87) % 208;
        box(x + 3 + j, y, 1, 23, "#08081930");
      }
    }
    for (const y of [LOW, HIGH]) {
      rect(18, y - 116, END - 36, 116, "#09051387", "#09051348");
      for (const offset of [8, 31, 34, 96]) box(18, y - offset, END - 36, 2, trim);
      for (let x = 21; x < END - 16; x += 114) {
        if (!front(x, 20)) continue;
        box(x, y - 119, 11, 119, night);
        box(x + 2, y - 119, 7, 119, trim);
        box(x + 2, y - 119, 1, 119, edge);
        for (const d of [22, 86]) box(x, y - d, 11, 4, wall);
        for (const sign of [-1, 1]) {
          const d = sign < 0 ? x - 14 : x + 7;
          box(d, y - 106, 19, 3, trim);
          box(d, y - 106, 19, 1, edge);
          box(d + sign * -3, y - 103, 17, 3, night);
        }
      }
    }
    if (type) {
      for (const y of [63, 193]) {
        for (let x = 22; x < 565; x++) {
          const drop = Math.abs(Math.sin((x - 26) * Math.PI / 114));
          box(x, y + 13 * drop, 1, 2, night);
          if (x % 18 === 0) box(x, y + 13 * drop, 3, 2, ink);
        }
      }
    }
    windowBay(desk, LOW);
    windowBay(lift === 193 ? 356 : 293, HIGH);
    windowBay(862, HIGH);
    crest(lift === 193 ? 162 : 173, 210, 44, room.kind);
    crest(lift === 193 ? 519 : 547, 103, 44, room.kind);
    if (lift === 193) {
      art(type === 2 ? "drone-charging-dock" : type ? "traffic-cones"
        : ["tonneau-provisions", "wicker-baskets", "straw-bales", "sake-casks"][room.kind], 531, LOW, 64, 69);
    }
    shelves(lift === 193 ? 87 : 425, HIGH);
    if (lift === 492) art(type === 2 ? "holo-planter" : type ? "recycling-bins"
      : ["tea-bench", "sake-casks", "wicker-baskets", "ratelier-vide"][room.kind], 58, HIGH, 64);
    art(room.prop, lift === 193 ? 295 : 374, LOW, 103, 87);
    if (room.open) {
      shelves(774, LOW);
      art(type === 2 ? "drone-charging-dock" : type ? "street-bench" : "alcove-tatami", 907, LOW, 128);
      art(type === 2 ? "courier-bot" : type ? "recycling-bins" : "armure-vide", 636, LOW, 71);
      door(973, HIGH);
      box(836, HIGH - 22, 50, 22, night);
      box(839, HIGH - 20, 44, 17, silk);
      box(836, HIGH - (room.prize ? 34 : 24), 50, 5, room.prize ? trim : light);
      for (const x of [841, 876]) box(x, HIGH - 20, 4, 17, edge);
      if (!room.prize) {
        box(857, HIGH - 19, 8, 8, light);
        glow(861, HIGH - 23, 55, ink, 0.43);
        text("◆", 861, HIGH - 37 + Math.sin(t * 4) * 2, ink, 13);
      }
      lamp(757, 52);
      lamp(935, 52);
    }
    door(DOOR, LOW);
    lintel(desk - 51, 194, 102);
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
    floor(15, LOW, END - 30);
    floor(15, HIGH, 659);
    floor(729, HIGH, END - 744);
    floor(10, 43, END - 20);
    ladder();
    for (const x of [52, 253, 544]) if (front(x, 55)) lamp(x, 55);
    for (const x of [134, desk + 51, 553]) if (front(x, 55)) lamp(x, 184);
    // La cloison s'efface vers le haut, dévoilant aussi le chemin de retour bas.
    if (room.panel < 1) {
      const y = 51 - room.panel * 253;
      box(575, y, 474, 256, night);
      box(577, y, 19, 245, trim);
      box(578, y, 3, 245, edge);
      for (const a of [14, 90, 144, 227]) box(575, y + a, 21, 8, night);
      const total = room.type ? 3 : 2;
      for (let a = 0; a < total; a++) {
        const lit = room.type === 1 ? room.lights & (1 << a) : room.step > a;
        box(584, y + 64 + a * 7, 4, 4, lit ? ink : wall);
      }
    } else {
      text("➜", 652, HIGH - 24, ink, 18);
      text("←", 678, LOW - 35, ink, 21);
      glow(702, HIGH, 43, ink, 0.08);
    }
    for (let n = 0; n < 66; n++) {
      const x = 23 + Math.floor((43 * n + t * 8) % 990);
      const y = 68 + Math.floor((73 * n + t * (type ? 23 : 5)) % 218);
      if ((x < 555 || room.open) && front(x)) box(x, y, 1, 1, ink + "a8");
    }
    box(p.x + p.w / 2 - 14, p.y + p.h - 1, 28, 2, "#050411aa");
    hero(p);
    if (!room.open && upper(room) && room.type === 1) {
      for (let n = 0; n < 3; n++) {
        const x = 294 + n * 26;
        const lightOn = room.lights & (1 << n);
        box(x - 11, 181, 22, 13, lightOn ? "#143c36" : night);
        text(lightOn ? "●" : "○", x, 191, lightOn ? "#77ffbc" : "#df8569", 11);
      }
    }
    const at = nearest(room);
    if (at) {
      const x = clamp(at.x, camera + 110, camera + 530);
      const y = upper(room) ? 83 : 209;
      const label = prompt("E · " + at.label);
      const width = Math.min(203, Math.max(96, label.length * 6.4 + 16));
      box(x - width / 2, y - 14, Math.round(width), 19, "#0b0913f5");
      box(x - width / 2, y + 5, Math.round(width), 1, trim);
      text(label, x, y - 1, "#fff3c8", 10, width - 8);
    }
    ctx.restore();
    text(room.timer ? room.toast : instruction(room), 320, 323, room.timer ? ink : "#ffdfad", 11, 520);
  }
  window.KageRooms = { record, enter, update, interact, nearest, instruction, draw };
})();
