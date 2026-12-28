/*
 * La simulation seule avance l'horloge et déclenche les sons. Les deux
 * passages de dessin partagent les mêmes rafales et les mêmes impacts.
 */
(function (host) {
  "use strict";

  const palettes = {
    rain:   ["#c2eaff", "#80aff0", "rain"],
    storm:  ["#d3f0ff", "#83bbff", "rain"],
    leak:   ["#b2fffa", "#45d9cd", "drip"],
    motes:  ["#fff4a8", "#f7b454", "gust"],
    leaves: ["#ffd681", "#c56a39", "gust"],
    ash:    ["#ded4c5", "#a99c98", "gust"],
    embers: ["#ffe38b", "#fc6329", "fire"],
    sparks: ["#daffff", "#38b8ff", "spark"],
    spores: ["#ffddf7", "#de72ff", "spirit"],
    data:   ["#c7ffff", "#4fe6ed", "data"],
    snow:   ["#e8ffff", "#a2daf1", "gust"],
    dust:   ["#ffdfae", "#d0b680", "gust"],
  };
  const fract = x => x - Math.floor(x);
  const wrap = (x, span) => fract(x / span) * span;
  const pulse = x => Math.max(0, 1 - x * x) ** 2;
  // Trente secondes de jeu par heure. Seul le temps de campagne est
  // sauvegardé, le soleil retrouve donc son angle après un chargement.
  let observed, lightState;
  function daylight(elapsed = 0) {
    if (observed === elapsed) return lightState;
    observed = elapsed;
    const hour = (7.5 + elapsed / 30) % 24;
    const arc = (hour - 6) * Math.PI / 12;
    const height = Math.sin(arc);
    const blend = Math.min(1, Math.max(0, (0.08 - height) / 0.42));
    lightState = {
      hour, sun: Math.max(0, height), night: blend * blend * (3 - 2 * blend),
      twilight: pulse(height / 0.58), slope: Math.cos(arc),
      phase: hour < 5 || hour >= 20 ? "night" : hour < 8 ? "dawn" : hour < 17 ? "day" : "dusk",
    };
    return lightState;
  }

  // La crête passe derrière le soleil au lever et au coucher. La
  // translation du ciel peint sert aussi au disque et aux bancs de nuages.
  function sunPosition(day, sky) {
    const parallax = sky ? (sky.x + sky.width / 2 - 320) * 0.62 : 0;
    return [Math.round(320 - 226 * day.slope + parallax), Math.round(139 - day.sun * 98)];
  }
  const cloudBanks = Array.from({ length: 36 }, (_, i) => {
    const w = 17 + (i * 29) % 115, height = 3 + i * 5 % 10;
    // Profil découpé par tranches de deux pixels. Les deux extrémités
    // s'effilent différemment selon la hauteur et le sens des courants.
    const bands = [];
    for (let j = 0; j < height; j += 2) {
      const t = j / height;
      const start = Math.round(w * ((1 - t) ** 2 * 0.45 + 0.1 * Math.sin(i + j * 0.4)));
      const end = Math.round(w * (1 - 0.38 * (1 - t) ** 2 + 0.07 * Math.cos(i * 5 - j * 0.7)));
      if (end > start) bands.push({ x: start, y: j, width: end - start });
    }
    return { x: (i * 281) % 786, y: 9 + (i * 47) % 134, w, bands, strata: i % 3 };
  });
  function drawHour(c, day, climate, sky, era) {
    if (!sky || !c.createRadialGradient) return;
    const { sun, night, twilight, slope } = day;
    const [x, y] = sunPosition(day, sky);
    const warmth = slope > 0;
    const clear = 1 - climate.rainfall * 0.62;
    const noon = Math.min(1, sun * 2.4);
    c.save();
    const gradient = c.createLinearGradient(0, 0, 0, 210);
    const high = era === 4 ? "#5d68a1" : era === 3 ? "#56768c" : "#4889ab";
    gradient.addColorStop(0, high);
    gradient.addColorStop(0.58, era === 4 ? "#bd94bf" : "#b6dadd");
    gradient.addColorStop(1, "#fae7bb");
    c.globalAlpha = 0.87 * noon;
    c.fillStyle = gradient;
    c.fillRect(0, 0, 640, 250);
    const dusk = c.createLinearGradient(0, 0, 0, 172);
    dusk.addColorStop(0, warmth ? "#8f739c" : "#493970");
    dusk.addColorStop(0.52, warmth ? "#ffae85" : "#e65c49");
    dusk.addColorStop(1, "#ffcb79");
    c.fillStyle = dusk;
    c.globalAlpha = twilight * 0.88;
    c.fillRect(0, 0, 640, 250);
    c.globalAlpha = 0.28 * night;
    c.fillStyle = "#131838";
    c.fillRect(0, 0, 640, 250);
    c.globalAlpha = climate.rainfall * 0.42;
    c.fillStyle = "#36445c";
    c.fillRect(0, 0, 640, 250);
    if (sun > 0) {
      const beam = Math.min(1, sun * 6) * clear;
      const halo = c.createRadialGradient(x, y, 4, x, y, 108);
      halo.addColorStop(0, "#fffab1");
      halo.addColorStop(0.26, "#ffd2878c");
      halo.addColorStop(1, "#ffdb8500");
      c.globalCompositeOperation = "screen";
      c.globalAlpha = beam;
      c.fillStyle = halo;
      c.fillRect(x - 108, y - 108, 216, 216);
      c.fillStyle = "#fffde6";
      const r = Math.round(14 + twilight * 5);
      for (let j = -r; j < r; j++) {
        const w = Math.round(Math.sqrt(r * r - (j + 0.5) ** 2));
        c.fillRect(x - w, y + j, 2 * w, 1);
      }
      c.globalCompositeOperation = "source-over";
    }
    // Trois vitesses de dérive, avec une tranche éclairée sur le côté
    // tourné vers l'astre. Pas de temps propre au dessin.
    for (const bank of cloudBanks) {
      const u = Math.floor(wrap(bank.x + sky.x + climate.wind * (0.06 + bank.strata * 0.034), 786)) - 140;
      if (u + bank.w < 0 || u >= 640) continue;
      const v = bank.y;
      c.fillStyle = "#252c4e";
      c.globalAlpha = (0.12 + climate.cover * 0.28) * (1 - 0.45 * night);
      for (const band of bank.bands) c.fillRect(u + band.x, v + band.y, band.width, 2);
      c.globalAlpha = (0.14 + twilight * 0.3) * clear * (1 - night);
      c.fillStyle = twilight > 0.3 ? "#ffe296" : "#fffcf2";
      const rim = v > y ? bank.bands[0] : bank.bands[bank.bands.length - 1];
      c.fillRect(u + rim.x + (x > u ? Math.floor(rim.width / 3) : 0), v + rim.y + (v > y ? -1 : 2),
        Math.ceil(rim.width * 0.65), 1);
    }
    c.restore();
  }
  // Les averses traversent aussi quelques lieux normalement secs. Les
  // intérieurs et les incendies de scénario gardent leur propre ambiance.
  const showers = new Set(["kai-forest-pass", "shigure-bamboo-grove", "bamboo-moon-clearing",
    "tsuru-rice-fields", "fields-mill-road", "castle-lower-court", "cyber-maglev-ruins"]);
  const sources = {
    embers: /foyer-incendie|burning-crop-pile|brasero-fer/,
    spores: /infected-root|racines|shrine-tech-altar/,
    motes: /lantern|lanterne|spring-basin|water-wheel/,
    sparks: /damaged-power-relay|drone-charging-dock/,
    data: /vending-terminal|shrine-tech-altar/,
  };
  // Centres et rayons en pixels du dessin recadré, hors marges transparentes.
  // Les reflets reprennent les abscisses et la couleur des mêmes ampoules.
  const lamps = {
    "votive-lanterns": { w: 273, h: 391, color: "#ffe193", bulbs: [[61, 171, 42, 43], [228, 176, 30, 30]] },
    "neon-kiosk": { w: 246, h: 390, color: "#78faff", bulbs: [[123, 170, 39, 43]] },
    "holo-planter": { w: 370, h: 336, color: "#79fcff", bulbs: [[72, 241, 22, 4], [301, 241, 22, 4]] },
    "battery-bank": { w: 327, h: 340, color: "#ff71c3", bulbs: [[65, 153, 17, 43], [135, 153, 17, 43], [206, 153, 17, 43]] },
  };

  // Première surface exposée dans chaque colonne du monde. Le même profil
  // arrête les traits de pluie, porte les dépôts et borne les éclaboussures.
  function skyline(area, ground) {
    const top = new Uint16Array(area.width).fill(ground);
    for (const p of area.platforms) {
      if (p.visual === false) continue;
      for (let x = Math.max(0, Math.ceil(p.x)); x < p.x + p.w && x < top.length; x++) {
        top[x] = Math.min(top[x], p.y);
      }
    }
    return top;
  }

  function contactSites(area, top, step, rain) {
    const drops = [];
    function add(x, phase, speed, origin) {
      const y = top[x];
      let left = 0, right = 0;
      while (left < 8 && top[x - left - 1] === y) left++;
      while (right < 8 && top[x + right + 1] === y) right++;
      // Une rafale ne doit pas faire passer une goutte à travers le bord
      // d'un toit plus haut avant son point d'impact.
      let maxSlope = rain && origin == null ? 0.2 : 0;
      if (maxSlope) {
        for (const p of area.platforms) {
          if (p.visual !== false && p.y < y && p.x > x) {
            maxSlope = Math.min(maxSlope, (Math.ceil(p.x) - x - 1) / (y - p.y));
          }
        }
      }
      drops.push({ x, y, left, right, maxSlope, phase, speed, origin });
    }
    for (let i = 0; i * step < area.width; i++) {
      const x = Math.floor((i + 0.1 + 0.8 * fract(i * 0.75488)) * step);
      if (x < top.length) add(x, fract(i * 0.618), 0.78 + fract(i * 0.399) * 0.48);
    }
    // Au bord inférieur de chaque décrochement, l'eau ruisselle à la
    // verticale jusqu'à la plateforme suivante ou jusqu'au sol.
    if (rain) {
      for (let x = 1; x < top.length - 1; x++) {
        const origin = Math.min(top[x - 1], top[x + 1]);
        if (top[x] - origin >= 18) add(x, fract(x * 0.41), 1.5, origin);
      }
    }
    return drops;
  }

  // Les plantes de la rue ont leur propre contact au sol, distinct du
  // premier plan en parallaxe. Garder libres les portes et les objets.
  const meadowColors = [
    ["#192a29", "#365447", "#81a269", "#dedb99", "#f0ac76"],
    ["#152727", "#275046", "#769d63", "#beda84", "#e7f2ab"],
    ["#33292a", "#72502d", "#bea34c", "#e8c369", "#fff0a5"],
  ];
  // Tiges, face ombrée, nervure et floraison par acte.
  const creepers = [
    ["#334238", "#496143", "#95ba73", "#ffb279"],
    ["#203933", "#406446", "#9ebf6a", "#ebd992"],
    ["#503b2e", "#8d5b29", "#d5aa5d", "#ffe29a"],
    ["#45272d", "#762d24", "#c05632", "#ffc467"],
    ["#342a38", "#70503c", "#e08048", "#ffe19c"],
    ["#1e2d38", "#205156", "#6db5a8", "#bedbff"],
    ["#222045", "#394180", "#47bebd", "#ff79e5"],
  ];
  function plantRoadside(area, ground, street) {
    const patches = [];
    if (!area || !/^(kai-|forest-|shigure-|bamboo-|tsuru-|fields-)/.test(area.id)) return patches;
    for (let i = 1; i * 57 < area.width - 60; i++) {
      const code = i * 271 + area.campaignRouteIndex * 131;
      const x = i * 57 + (code % 33);
      // La marche haute mesure parfois 20 px, mais le pied dessiné
      // de l'escalier occupe toute la volée.
      const onSteps = area.platforms.some(p => p.tile === "step" && p.accessTo
        && x > p.x + p.visualOffsetX - 18 && x < p.x + p.visualOffsetX + p.visualWidth + 18);
      if (onSteps || (street && Math.abs(street.x - x) < 58)
          || area.pickups?.some(p => p.y > ground - 50 && Math.abs(p.x - x) < 34)
          || area.portals.some(g => Math.abs(g.x - x) < 55)
          || area.checkpoints.some(g => Math.abs(g.x - x) < 42)
          || area.props.some(p => p.layer === "world" && p.bottomY >= ground - 10
            && p.x - 12 < x && p.x + p.width + 12 > x)) continue;
      patches.push({ x, variant: code % 4, bend: 0, speed: 0, cut: 0, contact: false });
    }
    return patches;
  }

  // Quatre profils par espèce. L'axe du cisaillement passe par les racines.
  const tuftSheets = new Map();
  function tuftSheet(species, variant) {
    const key = species * 4 + variant;
    if (tuftSheets.has(key)) return tuftSheets.get(key);
    const sheet = document.createElement("canvas");
    // Même pas de pixel que les sprites HD, y compris sur les épis.
    sheet.width = 96;
    sheet.height = 56;
    const ink = sheet.getContext("2d");
    const colors = meadowColors[species];
    const dot = (x, y, w, h, color) => {
      ink.fillStyle = color;
      ink.fillRect(x, y, w, h);
    };
    dot(18, 54, 60, 2, "#160e21a0");
    for (let i = 0; i < 39; i++) {
      const seed = i * 139 + key * 457 + i * i * 11;
      const root = 48 + (seed % 47) - 23;
      const dir = (seed % 3 ? 1 : -1) * (root > 48 ? 1 : -1);
      const tall = i < 5;
      const height = tall ? 29 + seed % 19 : 6 + seed % 17;
      const tilt = dir * (tall ? 3 + variant : 5 + seed % 14);
      const length = height + (tall && species === 2 ? 8 : 0);
      // Le dernier segment se recourbe sous le poids du grain.
      for (let n = 0; n < length; n++) {
        const t = Math.min(1, n / height);
        const tip = Math.max(0, n - height);
        const x = root + Math.round(tilt * t * t) + dir * tip;
        const y = 55 - Math.min(n, height) + Math.round(tip * tip / 10);
        const lit = t < 0.26 ? 0 : t < 0.65 ? 1 : 2;
        dot(x - 1, y, 4, 1, "#100d19ba");
        dot(x, y, tall || t < 0.6 ? 2 : 1, 1, colors[lit]);
        if (n % 5 !== 1 && t > 0.16) dot(x, y, 1, 1, colors[lit + (i % 3 ? 1 : 0)]);
        if (!tall) continue;
        if (n === 12 || n === 22) {
          const side = n === 12 ? dir : -dir;
          for (let k = 1; k < (species === 1 ? 14 : 8); k++) {
            const v = y - Math.round(k * (0.32 + k / 51));
            dot(x + side * k, v, 1, 3, colors[1]);
            dot(x + side * k, v, 1, 1, colors[k % 4 === 1 ? 3 : 2]);
          }
        }
        if (species === 0 && n === height - 1) {
          dot(x - 2, y - 2, 6, 4, "#883328");
          dot(x - 1, y - 4, 2, 4, "#ef7957");
          dot(x + 2, y - 3, 2, 3, colors[4]);
          dot(x, y - 1, 2, 2, "#fff6a9");
        } else if (species === 2 && n >= height - 4) {
          dot(x - 2, y, 5, 2, colors[1]);
          dot(x - (n % 2), y, 3, 1, colors[3 + n % 2]);
        }
      }
    }
    tuftSheets.set(key, sheet);
    return sheet;
  }

  // Volutes partagées entre les bancs de brume et les foyers des deux vues.
  // Une petite empreinte translucide par matière, sans lecture du framebuffer.
  const plumes = new Map();
  function plume(color) {
    if (plumes.has(color)) return plumes.get(color);
    const sheet = document.createElement("canvas");
    sheet.width = 120;
    sheet.height = 64;
    const c = sheet.getContext("2d");
    for (let n = 0; n < 36; n++) {
      const u = fract(n * 0.618) - 0.5;
      const x = 60 + u * 78;
      const y = 33 + Math.sin(u * 18) * 6 + Math.sin(n * 17) * 6;
      const r = 9 + Math.round(10 * fract(n * 0.413));
      const halo = c.createRadialGradient(x, y, 0, x, y, r);
      halo.addColorStop(0, color + "84");
      halo.addColorStop(0.52, color + "43");
      halo.addColorStop(1, color + "00");
      c.fillStyle = halo;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    plumes.set(color, sheet);
    return sheet;
  }

  function create(area, ground, width, roomCue, street, elapsed = 0) {
    const kind = area?.scenery?.weather;
    const wet = kind === "rain" || kind === "storm";
    const leak = kind === "leak";
    const [light, tint, cue] = palettes[kind] || [];
    const sound = roomCue || cue;
    const seed = area?.campaignRouteIndex || 0;
    const plants = plantRoadside(area, ground, street);
    const species = seed < 3 ? 0 : seed < 6 ? 1 : 2;
    const vines = new Map();
    let decks = area?.platforms || [];
    const leaf = creepers[(area?.actOrder || 1) - 1];
    function hangVines(decks) {
      for (const p of vines.keys()) if (!decks.includes(p)) vines.delete(p);
      for (const p of decks) {
        if (p.visual === false || p.ownerPropId || p.hearth || p.tile === "step"
            || p.w < 85 || p.y > ground - 42 || vines.has(p)) continue;
        const x = p.x + ((p.x + seed) % 2 ? 31 : p.w - 31);
        const y = p.y + 4;
        let floor = ground;
        for (const lower of decks) {
          if (lower.visual !== false && lower.y > y && x + 24 > lower.x && x - 24 < lower.x + lower.w)
            floor = Math.min(floor, lower.y);
        }
        const length = Math.min(floor - y - 5, 47 + x % 28);
        if (length >= 27) vines.set(p, { x, y, length, bend: 0, speed: 0, contact: false, cut: 0 });
      }
    }
    if (area?.actOrder) hangVines(area.platforms);
    let rustleAt = 0;

    function press(side, x, y) {
      const convoy = side.convoy;
      if (convoy?.moving && !side.escort && !side.activeEncounterId && y >= ground - 34) {
        const offset = (x - convoy.x) * convoy.direction;
        if (offset > -63 && offset < 50) return convoy.direction * 16;
      }
      for (const e of side.enemies || []) {
        if (e.dead || !(e.hp > 0) || y < e.y || y > e.y + e.h) continue;
        const dx = x - e.x - e.w / 2;
        if (Math.abs(dx) < e.w / 2 + 5) return Math.sign(e.knockbackX || e.vx || dx || 1) * (e.boss ? 18 : 12);
      }
      return 0;
    }
    // Même ressort amorti au sol et en hauteur, sans intégration par image.
    function bend(patch, target, dt) {
      const x = patch.bend - target;
      const t = 16 * dt, decay = Math.exp(-10 * dt);
      const c = decay * Math.cos(t), s = decay * Math.sin(t) / 16;
      patch.bend = target + c * x + s * (patch.speed + 10 * x);
      patch.speed = c * patch.speed - s * (356 * x + 10 * patch.speed);
      if (!target && Math.abs(patch.bend) + Math.abs(patch.speed) < 0.08) patch.bend = patch.speed = 0;
    }
    function disturb(side, dt, strike, rustle, still) {
      const p = side.player;
      const center = p.x + p.w / 2;
      for (const v of vines.values()) {
        const dx = v.x - center;
        const bottom = v.y + v.length;
        const close = Math.abs(dx) < 23 && p.y < bottom && p.y + p.h > v.y;
        if (strike) {
          // La lame peut toucher le bout d’une longue liane depuis le sol.
          const hit = Math.min(bottom, Math.max(v.y, p.y + p.h / 2));
          if (v.cut || p.y >= bottom || p.y + p.h <= v.y || !strike(v.x, hit + p.h / 2)) continue;
          v.cut = 8;
        } else {
          v.cut = Math.max(0, v.cut - dt);
          if (still || v.cut || (Math.abs(dx) > width && !v.bend)) continue;
          const hit = side.projectiles?.find(a => !a.dead && a.y >= v.y && a.y <= bottom && Math.abs(a.x - v.x) < 12);
          const force = hit ? Math.sign(hit.vx) * 25 : close ? Math.sign(p.vx || dx || 1) * 18 : press(side, v.x, bottom);
          bend(v, force, dt);
          const shake = force && !v.contact;
          v.contact = !!force;
          if (!shake) continue;
        }
        if (Math.abs(dx) < 180 && time >= rustleAt) {
          rustle(dx, !!strike, "fronds");
          rustleAt = time + 0.32;
        }
        if (still) continue;
        const wetLeaves = rainfall > 0.15 && top?.[v.x] === v.y - 4;
        for (let i = 0; i < (strike ? 10 : 4); i++) {
          const life = 0.45 + i * 0.053;
          side.particles.push({ x: v.x + (i * 11 % 19) - 9, y: bottom - 6 - i % 4 * 3,
            vx: (strike ? p.facing * 65 : v.speed * 0.34) + 10 * i % 33 - 17, vy: -17 - i * 8 % 53,
            gravity: 196, drag: 0.98, kind: "leaf", life, max: life, color: wetLeaves && i % 2 ? "#bdecff" : leaf[2 + i % 2],
            spin: 3 + i, size: 2 + i % 4 });
        }
      }
      for (const patch of plants) {
        if (patch.charred) continue;
        const dx = patch.x - center;
        if (strike && (patch.cut > 0 || !strike(patch.x))) continue;
        if (!strike) {
          patch.cut = Math.max(0, patch.cut - dt);
          if (still) continue;
          if (Math.abs(dx) > width && !patch.bend) continue;
          const target = Math.abs(dx) < 25 && p.y + p.h > ground - 13
            ? Math.sign(p.vx || dx) * (1 - Math.abs(dx) / 25) * 19 : press(side, patch.x, ground - 8);
          bend(patch, target, dt);
          const shake = target && !patch.contact && !patch.cut && Math.abs(p.vx) > 70 && Math.abs(dx) < 25;
          patch.contact = !!target;
          if (!shake) continue;
        } else {
          patch.cut = 5;
        }
        if (time >= rustleAt) {
          rustle(dx, !!strike);
          rustleAt = time + 0.32;
        }
        if (still) continue;
        for (let i = 0; i < (strike ? 9 : 3); i++) {
          const life = 0.61 + i * 0.045;
          side.particles.push({ x: patch.x + (i * 13 % 25) - 12, y: ground - 10 - (i * 7 % 11),
            vx: (strike ? p.facing * 95 : p.vx * 0.23) + sway * 20 + i * 13 % 47 - 23,
            vy: -(strike ? 69 : 22) - i * 23 % 45, gravity: 176, drag: 0.982,
            kind: "leaf", life, max: life, color: meadowColors[species][2 + i % 3], spin: i + 6, size: 3 + i % 4 });
        }
      }
    }
    function drawVines(ctx, deck, still) {
      const v = vines.get(deck);
      if (!v) return;
      const rain = top?.[v.x] === deck.y ? rainfall : 0;
      const grow = still ? (v.cut ? 0.22 : 1) : Math.max(0.22, 1 - v.cut / 3);
      const lean = still ? 0 : v.bend + sway * 13 + Math.sin(time * 2 + v.x) * 1.8;
      const dot = (x, y, w, h, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x), Math.round(y), w, h);
      };
      for (let n = -2; n <= 2; n++) {
        const root = v.x + 7 * n;
        const size = Math.round(v.length * grow * (n ? 0.48 + 0.47 * fract(root * 0.31) : 1));
        const shift = Math.min(size * 0.6, Math.max(-size * 0.6, lean));
        const height = Math.round(Math.sqrt(size * size - shift * shift));
        for (let j = 0; j < height; j += 2) {
          const t = j / height;
          const x = root + shift * t ** 1.5 + 2 * t * Math.sin(root + j * 0.21);
          const y = v.y + j;
          dot(x - 1, y, 3, 3, leaf[0]);
          dot(x, y, 1, 2, leaf[1]);
          if (j % 6 || !j) continue;
          const sign = (j / 6 + n) % 2 ? 1 : -1;
          const tip = x + sign * (3 + n % 2);
          dot(x + sign - 2, y - 1, 5, 3, leaf[0]);
          dot(tip - 2, y, 5, 3, leaf[1]);
          dot(tip - 1, y, 4, 1, leaf[2]);
          dot(tip + sign * 2, y + 2, 2, 2, leaf[2]);
          if ((root + j / 6) % 5 === 0) dot(tip - 1, y + 3, 3, 3, leaf[3]);
          if (rain > 0.32) dot(tip, y + 4, 1, 2, "#c4ebf9");
        }
      }
    }
    function drawPlants(ctx, cam, still) {
      if (typeof document.createElement !== "function" || !ctx.transform) return;
      for (const patch of plants) {
        if (patch.x < cam - 50 || patch.x > cam + width + 50) continue;
        if (patch.charred) {
          drawChar(ctx, patch, still);
          continue;
        }
        const lean = still ? 0 : patch.bend + sway * 7 + Math.sin(time * 2.8 + patch.x) * 1.4;
        const h = still ? (patch.cut ? 6 : 28) : Math.round((28 - Math.min(7, Math.abs(lean) * 0.4))
          * (1 - 0.78 * Math.min(1, patch.cut / 2)));
        ctx.save();
        ctx.translate(patch.x, ground);
        ctx.transform(1, 0, -lean / 28, 1, 0, 0);
        ctx.drawImage(tuftSheet(species, patch.variant), -24, -h, 48, h);
        ctx.restore();
      }
    }
    const storm = kind === "storm";
    const exterior = (!area?.scenery?.panorama || area.scenery.panorama === "clinic") && !roomCue;
    const settling = kind === "leaves" || kind === "snow" || kind === "ash" || kind === "dust";
    const changeable = showers.has(area?.id);
    const rainZone = changeable || wet;
    let top = rainZone || leak || settling ? skyline(area, ground) : null;
    const spacing = leak ? 183 : wet ? 12 : kind === "snow" ? 9 : 23;
    let sites = top ? contactSites(area, top, spacing, wet) : [];
    let drops = changeable ? contactSites(area, top, 12, true) : sites;
    function setPlatforms(platforms) {
      decks = platforms;
      if (area?.actOrder) hangVines(platforms);
      if (!top) return;
      const scene = { ...area, platforms };
      top = skyline(scene, ground);
      sites = contactSites(scene, top, spacing, wet);
      drops = changeable ? contactSites(scene, top, 12, true) : sites;
    }
    function coverAt(x, ear) {
      const col = Math.round(x);
      if (!top || !(top[col] < ear)) return;
      let left = 1, right = 1;
      while (left < 72 && top[col - left] < ear) left++;
      while (right < 72 && top[col + right] < ear) right++;
      return { shelter: Math.min(1, Math.min(left, right) / 32), opening: (left - right) / 72 };
    }
    const pools = rainZone || leak
      ? area.props.filter(p => lamps[p.file] || /lantern|lanterne|vending|torii|generator|neon|foyer-incendie/.test(p.file))
      : [];
    const period = 16 + (seed % 5) * 2.3;
    const strike = 5 + (seed % 4) * 1.15;
    const echo = strike + 0.85 + (seed % 3) * 0.32;
    const direction = wet || seed % 3 === 1 ? -1 : 1;
    const signals = [];
    let time = 0, cycle = 0, gust = 0, intensity = 0, wind = 0, sway = 0;
    // Un front traverse la zone en une minute et demie. Couverture nuageuse,
    // pluie et eau au sol suivent la même courbe que le ciel.
    const baseCover = { storm: 0.92, rain: 0.8, snow: 0.72, ash: 0.62, embers: 0.55, leaves: 0.46, spores: 0.5 }[kind] ?? 0.4;
    let pressure, puddle = leak ? 0.5 : 0;
    let nextCue = wet ? 0.3 : 1.4 + (seed % 5) * 0.27;
    let beat = 0, rainfall = wet ? 1 : 0, nextRain = 0;
    const frontDuration = 74 + seed % 4 * 5;
    const frontPeak = 27 + seed % 6 * 3;
    // Horloge de campagne pour le front et le sol. Les sons ponctuels,
    // empreintes, impacts et particules gardent leur horloge locale.
    let clock = elapsed;
    const region = (area?.actOrder || 1) * 1.41;
    function rainAt(t) {
      if (t <= 0) return Number(wet);
      const pass = Math.floor(t / frontDuration);
      const shift = pass ? Math.sin(pass * 3.8 + region) : 0;
      // Dans les secteurs habituellement pluvieux, limiter l'accalmie à
      // moins de 24 s pour que la relève puisse encore réparer son abri.
      const half = wet ? 15.5 + shift * 0.6 : pass ? 18 + shift * 3 : 21;
      const wave = pulse((t % frontDuration - frontPeak - shift * 4) / half);
      const core = Math.min(1, wave * (wet ? 1.36 : 1.5 + shift * 0.45));
      return wet ? 1 - core : core;
    }
    function updateFront(t) {
      clock = t;
      pressure = 0.5 + 0.5 * Math.sin(t * 0.068 + region - 0.19 * seed);
      if (!rainZone) return;
      rainfall = rainAt(t);
      // Mémoire des 24 dernières secondes. Le remplissage des flaques
      // comme l'évaporation se poursuivent quand Akio change de lieu.
      let damp = 0;
      for (let n = 0; n < 12; n++) damp += rainAt(t - 1 - n * 2) * (12 - n);
      puddle = damp / 78 * (0.75 + 0.22 * pressure);
    }
    updateFront(elapsed);
    const flash = () => storm && rainfall > 0.35 ? pulse((cycle - strike) / 0.62) : 0;

    // Les bassins et les vannes alimentent le chemin même entre deux averses.
    // Coordonnées du monde. Le contact, le reflet et les berges partagent
    // les mêmes intervalles, même lorsque la caméra change de sens.
    const water = [];
    function basin(x, half) {
      water.push({ x: Math.round(x), half, permanent: true });
    }
    function spill(x) {
      const pool = water.find(w => w.x === Math.round(x) && w.permanent);
      if (pool) pool.half = 106;
      else basin(x, 78);
    }
    for (const prop of area?.props || []) {
      if (prop.bottomY !== ground) continue;
      if (["forest-spring-basin", "bassin-purification", "irrigation-sluice"].includes(prop.file)) {
        basin(prop.x + prop.width / 2, prop.file === "irrigation-sluice" ? 74 : 52);
      }
    }
    if (area?.id === "fields-drowned-paddies") basin(218, 138);
    // Bassins et roues projettent des embruns en continu.
    const springs = (area?.props || []).flatMap(p => {
      const at = { "forest-spring-basin": [0.45, 0.7], "irrigation-water-wheel": [0.06, 1.1], "irrigation-sluice": [0.05, 0.8] }[p.file];
      return at ? [{ x: p.x + p.width / 2, y: (p.bottomY ?? ground) - p.width * at[0], power: at[1] }] : [];
    });
    if (rainZone || leak) {
      for (let cell = 0; cell * 74 < area.width; cell++) {
        const size = fract(Math.sin(cell * 12.9898 + seed) * 43758.5453);
        const x = cell * 74 + 37 + Math.round((size - 0.5) * 40);
        if (water.some(w => w.permanent && Math.abs(w.x - x) < w.half)) continue;
        water.push({ x, size, half: 0 });
      }
    }
    function waterLevel() {
      for (const w of water) {
        if (w.permanent) continue;
        const half = Math.round((puddle * 1.25 - w.size * 0.8) * 62);
        w.half = puddle < 0.12 || half < 5 ? 0 : half;
      }
    }
    waterLevel();
    function surfaceAt(x, base) {
      let bank = false;
      for (const w of water) {
        if (!w.half) continue;
        const d = Math.abs(x - w.x) - w.half;
        if (d <= 0) return "water";
        if (d <= 32) bank = true;
      }
      return bank && base === "earth" ? "mud" : base;
    }

    const tracks = [];
    // La paille en feu attend le passage du joueur. Les lanternes et
    // foyers cassés par un coup transmettent leur chaleur au même réseau.
    const straw = plants.length ? area.props.filter(p => p.file === "burning-crop-pile" && p.layer === "world")
      .map(p => p.x + p.width / 2) : [];
    const embers = [];
    function kindle(x) {
      if (plants.length) embers.push({ x, due: time + 0.49 });
    }
    function spread(center, blocked, effect) {
      for (let i = straw.length - 1; i >= 0; i--) {
        if (Math.abs(straw[i] - center) > 310) continue;
        kindle(straw[i]);
        straw.splice(i, 1);
      }
      for (let i = embers.length - 1; i >= 0; i--) {
        const source = embers[i];
        if (time < source.due) continue;
        embers.splice(i, 1);
        if (rainfall > 0.55) continue;
        for (const sign of [-1, 1]) {
          // La touffe la plus proche fait écran, même coupée. Impossible
          // de sauter le coupe-feu, un bassin ou une porte fermée.
          const reach = 134 + 38 * sway * sign - 45 * rainfall;
          let next;
          for (const p of plants) {
            const d = sign * (p.x - source.x);
            if (d > 0 && d <= reach && (!next || d < sign * (next.x - source.x))) next = p;
          }
          if (!next || next.cut || next.charred || blocked(source.x, next.x)) continue;
          const left = Math.min(source.x, next.x), right = Math.max(source.x, next.x);
          if (water.some(w => w.half && w.x + w.half >= left && w.x - w.half <= right)) continue;
          next.charred = true;
          next.until = time + 3.2;
          kindle(next.x);
          effect(next.x, "brush-fire");
        }
      }
      for (const p of plants) {
        if (!p.charred || p.until <= time) continue;
        if (rainfall > 0.55 || surfaceAt(p.x, "earth") === "water") douse(p, effect);
      }
    }
    function douse(patch, effect) {
      patch.until = time;
      patch.steam = time + 0.86;
      const i = embers.findIndex(e => e.x === patch.x);
      if (i !== -1) embers.splice(i, 1);
      effect(patch.x, "douse");
    }
    function splashAt(x, power, blocked, effect) {
      if (surfaceAt(x, "earth") !== "water") return;
      for (const p of plants) {
        if (p.until > time && Math.abs(x - p.x) <= 102 * power && !blocked(x, p.x)) douse(p, effect);
      }
    }
    function drawChar(ctx, patch, still) {
      ctx.save();
      ctx.translate(patch.x, ground);
      const burning = patch.until > time;
      const t = still ? 0 : time;
      for (let i = -5; i <= 5; i++) {
        const h = 3 + (17 + i * 7) % 4;
        ctx.fillStyle = "#271f21";
        ctx.fillRect(i * 3, -h, 2, h);
        ctx.fillStyle = burning ? "#ff9744" : "#786d68";
        ctx.fillRect(i * 3, -h, 2, 1);
      }
      if (burning) {
        ctx.globalCompositeOperation = "lighter";
        const strength = Math.min(1, (patch.until - time) * 1.6);
        const halo = ctx.createRadialGradient(0, -9, 0, 0, -9, 40);
        halo.addColorStop(0, "#ff5300ae");
        halo.addColorStop(1, "#fa370000");
        ctx.globalAlpha = strength;
        ctx.fillStyle = halo;
        ctx.fillRect(-40, -49, 80, 57);
        for (let i = -4; i <= 4; i++) {
          const phase = fract(t * 2.8 + i * 0.371 + patch.x * 0.37);
          const height = 11 + Math.round((1 - phase) * (21 - Math.abs(i) * 3));
          for (let h = 0; h < height; h += 3) {
            ctx.fillStyle = h < height * 0.4 ? "#ffbb40" : "#ec370e";
            const dx = Math.sin(i + t * 9 + h * 0.29) * h * 0.12 + (still ? 0 : h * sway * 0.5);
            ctx.fillRect(i * 3 + Math.round(dx), -h - 4, h > height * 0.63 ? 2 : 4, 3);
          }
          if (!still) ctx.fillRect(i * 4 + Math.round(phase * sway * 24), -24 - Math.floor(phase * 23), 1, 2);
        }
      } else if (!still && patch.steam > time) {
        ctx.globalAlpha = (patch.steam - time) * 0.58;
        ctx.fillStyle = "#e6e9de";
        for (let i = 0; i < 7; i++) {
          const h = fract(t * 1.7 + i * 0.41);
          ctx.fillRect(i * 5 - 18 + h * sway * 12, -6 - h * 36, 4 + h * 5, 3);
        }
      }
      ctx.restore();
    }
    let boot = 0, residue = 0, stain;
    function footprint(x, y, material, facing, power) {
      if (tracks.length >= 32) tracks.shift();
      const liquid = material === "water";
      if (liquid || material === "mud") {
        residue = 4;
        stain = liquid ? "#89c8d9" : "#593322";
      } else if (residue) residue--;
      const color = residue ? stain : kind === "snow" ? "#bcd2ef" : "#27191a";
      tracks.push({ x: Math.round(x), y: y + (++boot % 2 ? 4 : 9), facing, power,
        start: time, color, liquid, life: liquid ? 0.84 : residue ? 6 : 3.2 });
    }
    function drawTracks(ctx, cam) {
      ctx.save();
      for (const mark of tracks) {
        const x = mark.x - cam, y = mark.y, t = (time - mark.start) / mark.life;
        if (t >= 1 || x < -85 || x > width + 85) continue;
        if (!mark.liquid) {
          ctx.globalAlpha = (1 - t * t) * (0.42 + mark.power * 0.31);
          ctx.fillStyle = mark.color;
          ctx.fillRect(x - mark.facing * 4 - 1, y, 3, 2);
          ctx.fillRect(x + mark.facing * 2 - 2, y - 1, 5, 3);
          ctx.fillStyle = "#efca92";
          ctx.globalAlpha *= 0.46;
          ctx.fillRect(x + mark.facing * 2 - 2, y + 2, 4, 1);
          continue;
        }
        // Deux fronts amortis. Arrêter chaque arc au rivage et garder
        // son ellipse dans les quinze lignes du plan d'eau.
        for (const phase of [t, t - 0.19]) {
          if (phase < 0) continue;
          const r = (28 + 53 * mark.power) * (2 * phase - phase * phase);
          ctx.globalAlpha = (1 - t) * (phase === t ? 0.89 : 0.46);
          for (let i = 0; i < 32; i++) {
            const a = i * Math.PI / 16;
            const u = Math.round(mark.x + Math.cos(a) * r);
            const v = Math.round(Math.sin(a) * Math.min(6, r * 0.14));
            if (!water.some(w => w.half && Math.abs(mark.x - w.x) <= w.half &&
                ((u - w.x) / w.half) ** 2 + (v / 7.5) ** 2 <= 1)) continue;
            ctx.fillStyle = v < 0 ? "#70d5ec" : "#d0f9ff";
            ctx.fillRect(u - cam - 1, ground + 8 + v, 3, 1);
          }
        }
      }
      ctx.restore();
    }

    function advance(dt, play, elapsed = clock + dt) {
      const previous = cycle;
      time += dt;
      cycle = time % period;
      gust = exterior ? pulse((cycle - strike) / 3.8) : 0;
      updateFront(elapsed);
      // Même à l'abri du vent, le pic de cendres ou de fuite peut
      // déclencher l'alerte du poste quand le front est au plus bas.
      intensity = (0.46 + 0.22 * Math.sin(time * 0.87 + seed)) * (0.76 + 0.44 * pressure) + 0.32 * gust;
      if (rainZone) waterLevel();
      // Intégrale de la rafale. Les feuilles ne rebroussent pas chemin
      // lorsque le vent retombe, même au changement de période.
      const u = Math.max(-1, Math.min(1, (cycle - strike) / 3.8));
      const travel = (time - cycle) / period * 16 / 15 + u - 2 * u ** 3 / 3 + u ** 5 / 5 + 8 / 15;
      wind = exterior ? direction * (7 * time + 5 * Math.sin(time) + 110 * travel) : 0;
      sway = exterior ? direction * (0.16 + 0.1 * Math.cos(time) + 0.72 * gust) : 0;
      if (storm && previous < echo && cycle >= echo && rainfall > 0.35) play("thunder", 0.78);
      if (exterior && previous < strike - 2 && cycle >= strike - 2) {
        play("gust", wet ? 0.45 : 0.65);
      }
      if (time >= nextCue && sound) {
        if (!wet && (sound !== "gust" || !exterior)) {
          play(sound, roomCue ? 0.35 : 0.48);
        }
        nextCue = time + 4.8 + 4.6 * fract(++beat * 0.618 + seed * 0.31);
      }
      if (rainfall > 0.05 && time >= nextRain) {
        play("rain", rainfall * (0.36 + intensity * 0.55));
        nextRain = time + 1.8;
      }
      while (signals.length && time - signals[0].start > 0.9) signals.shift();
    }

    // Vérifier toute la largeur du motif, même le bout d'une feuille
    // tournée sur elle-même qui dépasse de deux pixels à gauche.
    function aboveSurface(x, last, bottom) {
      for (let col = x; col <= last; col++) if (bottom > top[col]) return false;
      return true;
    }

    // Décalage de caméra propre à chaque profondeur. Les rafales couchent
    // les feuilles et allongent les traînées, sans accélérer le temps de jeu.
    function drift(ctx, cam, near, rain) {
      const lift = kind === "embers" || kind === "spores" || kind === "sparks";
      const luminous = lift || kind === "motes";
      // L'averse épaissit avec le front. Les premières gouttes restent les
      // mêmes : aucune ne saute quand le nombre change.
      const count = rain ? Math.round((near ? 42 : 82) * (0.7 + intensity * 0.9)) : near ? 12 : 28;
      const offset = near ? 211 : 0;
      const velocity = rain ? 284 : kind === "data" ? 47 : kind === "snow" ? 29 : kind === "leaves" ? 26 : lift ? 21 : 9;
      for (let i = offset; i < offset + count; i++) {
        const z = (near ? 1.02 : 0.46) + fract(i * 0.4521) * 0.37;
        const wave = Math.sin(i + time * (0.75 + z));
        const dx = rain ? -35 * time + wind : wind * 1.6 + wave * 6;
        const x = Math.floor(wrap(211 * i - cam * z + (kind === "data" ? 0 : dx * z), width + 24)) - 12;
        const f = fract(i * 0.4409 + velocity * z * time / (ground + 24));
        const y = Math.floor((lift ? 1 - f : f) * (ground + 24) - 12);
        if (near && top) {
          const end = y + (rain ? (gust > 0.2 ? 15 : 10) : 3);
          if (!aboveSurface(x + cam - 2, x + cam + (rain ? 0 : 3), end)) continue;
        }
        const fade = Math.min(1, f * 13, (1 - f) * 13);
        const size = near ? 2 : 1;
        ctx.globalAlpha = fade * (near ? 0.72 : 0.5) * (0.73 + wave * 0.24);
        ctx.fillStyle = rain ? palettes.rain[i % 3 ? 0 : 1] : i % 3 ? light : tint;
        if (rain) {
          ctx.globalAlpha *= rainfall * (0.48 + intensity * 0.45);
          const len = near ? 5 : 3;
          ctx.fillRect(x, y, 1, len);
          ctx.fillRect(x - 1, y + len, 1, len);
          if (near && gust > 0.2) ctx.fillRect(x - 2, y + 2 * len, 1, len);
        } else if (kind === "data") {
          ctx.fillRect(x, y, size, size + 1);
          ctx.globalAlpha *= 0.38;
          ctx.fillRect(x, y - 10, 1, 8);
          ctx.fillRect(x + 2, y - 6, 1, 2);
        } else if (kind === "leaves") {
          const face = Math.round(wave * 2);
          ctx.fillRect(x, y, size + Math.abs(face), 1);
          ctx.fillStyle = tint;
          ctx.fillRect(x + face, y + 1, size, size);
        } else {
          ctx.fillRect(x, y, size, size);
          if (luminous) {
            ctx.globalAlpha *= 0.28;
            ctx.fillStyle = tint;
            ctx.fillRect(x - size, y - size, 3 * size, 3 * size);
            ctx.globalAlpha *= 0.45;
            ctx.fillRect(x - 3 * size, y - 3 * size, 7 * size, 7 * size);
          }
        }
      }
    }

    // Le trait est placé derrière les silhouettes lointaines. Sa géométrie
    // ne change pas tant que le même éclair reste visible.
    function lightning(ctx, cam) {
      const alpha = pulse((cycle - strike) / 0.39);
      if (!flash() || !alpha) return;
      const ordinal = seed + Math.floor(time / period);
      let x = Math.round(100 + fract(ordinal * 0.618) * (width - 100) - cam * 0.035);
      ctx.save();
      for (let n = 0; n < 34; n++) {
        const y = n * 4;
        const dx = Math.round(13 * fract(Math.sin(n + ordinal) * 317.59) - 7);
        ctx.globalAlpha = alpha * 0.17;
        ctx.fillStyle = "#93cfff";
        ctx.fillRect(x - 4, y, 10, 7);
        ctx.globalAlpha = alpha * 0.94;
        ctx.fillStyle = "#e8faff";
        ctx.fillRect(x, y, 2, 4);
        ctx.fillRect(Math.min(x, x + dx), y + 3, 2 + Math.abs(dx), 1);
        if (n === 7 || n === 19) {
          ctx.globalAlpha = alpha * 0.62;
          for (let k = 0; k < 10; k++) ctx.fillRect(x + 3 * k, y + 3 * k + (k % 3), 4, 2);
        }
        x += dx;
      }
      ctx.restore();
    }

    function rear(ctx, cam) {
      ctx.save();
      if (storm) {
        // Une seule lueur dans le ciel, sans flash blanc sur les personnages.
        const glow = flash();
        if (glow > 0) {
          ctx.fillStyle = "#b5d6ff";
          for (let row = 0; row < 18; row++) {
            ctx.globalAlpha = (1 - row / 18) * 0.21 * glow;
            ctx.fillRect(0, row * 11, width, 11);
          }
        }
      }
      if (!wet && !leak) drift(ctx, cam, false, false);
      if (rainfall) drift(ctx, cam, false, true);
      ctx.restore();
    }

    // Deux nappes de condensation au ras de la route. Le bord d'une nappe
    // est déjà hors champ lorsqu'elle revient de l'autre côté de l'écran.
    function haze(ctx, cam, day, still) {
      if (!area || typeof document === "undefined" || !document.createElement || !ctx.drawImage) return;
      const damp = Math.max(rainfall, puddle, leak ? 0.74 : 0);
      const layer = exterior ? 0.06 + day.twilight * 0.17 + day.night * 0.047 : 0.093;
      const density = Math.min(0.47, layer + damp * 0.21 + (still ? 0 : flash()) * 0.15);
      const sheet = plume(area.scenery.mist);
      const motion = still ? 0 : time;
      const drift = still ? 0 : exterior ? wind : time * 5;
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 10; i++) {
        const near = i > 4;
        const z = near ? 0.89 : 0.59;
        const phase = i * 1.71 + seed;
        const span = width + 520;
        const size = 300 + Math.floor(142 * fract(phase));
        const offset = (still ? 0 : -cam * z) + drift * z + 36 * Math.sin(phase + motion * 0.24);
        const x = Math.round(wrap((i % 5) * span / 5 + seed * 31 + offset, span)) - 260;
        const h = Math.round((near ? 50 : 110) + 35 * damp + 10 * Math.cos(motion * 0.65 + phase));
        const base = ground - (near ? 0 : 25);
        ctx.globalAlpha = density * (0.77 + 0.15 * Math.sin(phase + motion * 0.36));
        ctx.drawImage(sheet, x - Math.round(size / 2), base - h, size, h);
      }
      ctx.restore();
    }

    // On travaille dans le repère des rayons parallèles. La tranche
    // horizontale d’un toit est projetée vers le ciel, puis chaque colonne
    // s'arrête sur le premier toit rencontré. Les trous laissent passer le jour.
    const limits = area && new Uint16Array(width + ground + 2);
    function sunbeams(ctx, cam, day, still) {
      if (!area || !ctx.transform || !ctx.createLinearGradient) return;
      const artificial = !exterior || day.night > 0.5;
      const slope = exterior ? 0.46 * day.slope : 0.09;
      const margin = Math.ceil(ground / 2);
      limits.fill(ground);
      for (const p of decks) {
        if (p.visual === false) continue;
        const left = Math.round(p.x - cam - p.y * slope) + margin;
        if (left >= limits.length || left + p.w <= 0) continue;
        for (let k = Math.max(0, left); k < Math.min(limits.length, left + p.w); k++)
          limits[k] = Math.min(limits[k], p.y);
      }
      const cool = area.actOrder >= 6;
      const hue = cool ? (seed % 2 ? "#96eaff" : "#c2aaff")
        : artificial ? (exterior ? "#acccfa" : "#ffc580") : day.twilight > 0.4 ? "#ffb365" : "#ffeab1";
      const air = Math.max(puddle, rainfall, leak ? 0.54 : 0);
      const power = exterior ? (0.27 + day.sun * 0.36 + day.twilight * 0.17) *
        (1 - 0.77 * rainfall) * (1.17 - 0.42 * pressure + air * 0.65) : 0.49;
      const seconds = still ? 0 : clock;
      ctx.save();
      ctx.transform(1, 0, slope, 1, 0, 0);
      ctx.globalCompositeOperation = "screen";
      const gap = 293 + seed * 17 % 107;
      const drift = exterior ? 0.41 * (still ? 0 : wind) : 0;
      const start = wrap(seed * 271 - cam + drift, gap) - gap;
      for (let x = start - gap; x < width + margin; x += gap) {
        const center = Math.round(x + 24 * Math.sin((x + cam - drift) * 0.05 + seconds * 0.26));
        const radius = artificial ? 43 : 69;
        if (center + radius < -margin || center - radius > width + margin) continue;
        const beam = ctx.createLinearGradient(center - radius, 0, center + radius, 0);
        for (const [pos, a] of [[0,"00"],[0.19,"19"],[0.29,"14"],[0.37,"59"],[0.44,"28"],
          [0.51,"53"],[0.66,"25"],[0.73,"35"],[0.76,"18"],[1,"00"]]) beam.addColorStop(pos, hue + a);
        const end = Math.min(width + margin, center + radius);
        for (let u = Math.max(-margin, center - radius); u < end;) {
          const y = limits[margin + u];
          let b = u + 1;
          while (b < end && y === limits[margin + b]) b++;
          ctx.globalAlpha = Math.min(1, power);
          ctx.fillStyle = beam;
          ctx.fillRect(u, 0, b - u, y);
          ctx.globalAlpha = Math.min(1, power * 1.65);
          ctx.fillRect(u, y - 3, b - u, 3);
          u = b;
        }
        if (still) continue;
        ctx.fillStyle = hue;
        for (let i = 0; i < 15; i++) {
          const u = center + Math.floor(radius * 0.68 * Math.sin(i * 5 + seconds * 0.43));
          const y = Math.floor(fract(i * 0.618 + seconds * 0.037) * ground);
          if (y + 2 > (limits[margin + u] || 0)) continue;
          ctx.globalAlpha = power * (0.48 + 0.42 * Math.sin(i + seconds * 1.85));
          ctx.fillRect(u, y, 1, 2);
        }
      }
      ctx.restore();
    }

    // L'eau s'accumule au rebord exposé. Chaque filet se termine exactement
    // sur le premier appui sous la gouttière, sans traverser les paliers.
    function runoff(ctx, cam) {
      if (!rainZone || rainfall <= 0.36 || typeof document === "undefined" || !ctx.drawImage) return;
      const flow = (rainfall - 0.36) / 0.64;
      const spray = plume("#b2e3fd");
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (const drop of drops) {
        const x = drop.x - cam;
        const { origin, y, left, right, phase } = drop;
        if (origin == null || y - origin < 27 || x < -30 || x > width + 30) continue;
        const beat = time * 2.4 + phase * 7;
        const rush = flow * (0.53 + 0.3 * Math.sin(beat) + 0.16 * gust);
        ctx.fillStyle = "#bceaff";
        const edge = right > left ? 1 : -1;
        const length = y - origin;
        ctx.globalAlpha = 0.26 * rush;
        ctx.fillRect(x, origin, 1, length);
        for (let i = 0; i < 6; i++) {
          const age = fract(beat * 0.4 + i * 0.167);
          const bottom = Math.round(length * age * age);
          const size = Math.min(bottom, 1 + Math.round(12 * age));
          ctx.globalAlpha = rush * (0.38 + 0.18 * Math.sin(i + beat));
          const side = i % 2 && (edge > 0 ? right : left) > 0 ? edge : 0;
          ctx.fillRect(x + side, origin + bottom - size, 1, size);
        }
        ctx.globalAlpha = rush * 0.41;
        ctx.drawImage(spray, x - 21, y - 15, 42, 15);
        for (let n = 0; n < 5; n++) {
          const t = fract(time * 3.19 + n * 0.213 + phase);
          const dx = (n % 2 ? right : -left) * t;
          ctx.globalAlpha = rush * (1 - t);
          ctx.fillRect(x + Math.round(dx), y - 1 - Math.round(t * (1 - t) * (18 + 4 * n)), 1, 1);
        }
      }
      ctx.restore();
    }

    function illuminate(ctx, lamp, left, base, w, h, phase, reflection = false) {
      const alpha = ctx.globalAlpha;
      ctx.fillStyle = lamp.color;
      for (const [u, v, rx, ry] of lamp.bulbs) {
        const x = left + Math.floor(w * u / lamp.w);
        const dx = Math.max(1, Math.round(w * rx / lamp.w));
        const power = alpha * (0.17 + 0.075 * Math.sin(time * 1.8 + phase + u));
        if (reflection) {
          for (let n = 0; n < 7; n++) {
            const wave = Math.sin(n * 2 + time * 3 + phase + u);
            const r = Math.round(dx * (1.2 - n * 0.1));
            ctx.globalAlpha = power * (1 - n / 7) * (0.8 + wave * 0.2);
            ctx.fillRect(x - r + Math.round(wave * n * 0.4), base + n, 2 * r + 1, 1);
          }
          continue;
        }
        const y = base - h + Math.floor(h * v / lamp.h);
        const dy = Math.round(h * ry / lamp.h);
        for (let j = -dy; j <= dy; j++) {
          const falloff = 1 - (j / (dy + 1)) ** 2;
          const r = Math.round(dx * Math.sqrt(falloff));
          ctx.globalAlpha = power * falloff;
          ctx.fillRect(x - r, y + j, 2 * r + 1, 1);
        }
      }
    }

    // Dans le même repère et le même ordre de profondeur que le sprite.
    function propEffect(ctx, file, cx, base, sprite) {
      if (!lamps[file] && file !== "tea-bench" && !sources[kind]?.test(file)) return;
      const x = Math.round(cx);
      const { width: w, height: h } = sprite;
      const alpha = ctx.globalAlpha;
      ctx.save();
      const left = Math.round(cx - w / 2);
      if (lamps[file]) {
        illuminate(ctx, lamps[file], left, base, w, h, cx);
        ctx.restore();
        return;
      }
      if (file === "tea-bench") {
        // Le filet part du bec, à gauche de l'anse, et s'efface en montant.
        const spout = left + Math.floor(w * 300 / 422);
        const y = base - h + Math.floor(h * 42 / 207);
        const rise = Math.max(5, Math.round(h * 0.4));
        ctx.fillStyle = "#ffefda";
        for (let i = 0; i < rise; i++) {
          const t = i / rise;
          const wave = Math.sin(7 * t - time * 2.4 + cx);
          ctx.globalAlpha = alpha * (1 - t) * (0.35 + wave * 0.08);
          ctx.fillRect(spout + Math.round(t * (wave * 2 + sway * 5 - 1)), y - i, 1, 1);
        }
        ctx.restore();
        return;
      }
      const spark = kind === "sparks";
      const data = kind === "data";
      for (let i = 0; i < 9; i++) {
        const t = fract(i * 0.618 + time * (spark ? 1.7 : data ? 0.64 : 0.39) + x * 0.03);
        const lateral = (fract(i * 0.423 + x * 0.13) - 0.5) * Math.min(87, w) * 0.78;
        const dx = spark ? lateral * t : lateral + (data ? 0 : t * (sway * 29 + Math.sin(i + t * 7) * 8));
        const y = data ? -h * (0.9 - t * 0.8)
          : spark ? -h * 0.67 * (1 - t) - 90 * t * (1 - t)
            : -h * 0.54 - (27 + i * 5) * t;
        const px = x + Math.round(dx), py = base + Math.round(y);
        ctx.globalAlpha = alpha * 3.6 * t * (1 - t);
        ctx.fillStyle = light;
        ctx.fillRect(px, py, 2, spark ? 1 : 2);
        ctx.fillStyle = tint;
        ctx.globalAlpha *= 0.36;
        if (data) ctx.fillRect(px, py - 7, 1, 7);
        else ctx.fillRect(px - 1, py - 1, 4, 4);
      }
      ctx.restore();
    }

    // Petits amas accrochés à la surface, hors de portée des toits.
    // Le vent en soulève quelques fragments avant de les redéposer.
    function deposits(ctx, cam) {
      const snow = kind === "snow";
      for (const site of sites) {
        const x = site.x - cam;
        if (x < -32 || x > width + 32) continue;
        const { y, speed, phase, left, right } = site;
        const size = 1 + Math.round((snow ? 4 : 2) * phase);
        const start = Math.min(left, size), end = Math.min(right, size);
        ctx.fillStyle = tint;
        ctx.globalAlpha = snow ? 0.62 : 0.44;
        ctx.fillRect(x - start, y - 1, 1 + start + end, 2);
        ctx.fillStyle = light;
        ctx.fillRect(x - start, y - 1 - Number(snow), start + 1, 1);
        const t = fract(time * speed * 0.72 + phase);
        const shift = Math.round(sway * t * 24);
        const height = Math.round((snow ? 28 : 44) * gust * t * (1 - t));
        if (height && top[site.x + shift] === y && aboveSurface(site.x + shift, site.x + shift + 2, y)) {
          ctx.globalAlpha = 0.74 * (1 - t);
          ctx.fillRect(x + shift, y - height, snow ? 2 : 3, 1);
        }
      }
    }

    function splashes(ctx, cam, broken) {
      // Le tablier se dessine après les décors lointains. Son reflet doit
      // rester visible même si la source est au fond de la rue.
      for (const { id, file, x, width: w, bottomY = ground, perspectiveScale = 1 } of pools) {
        if (broken?.has(id)) continue;
        const center = Math.round(x + w * 0.5) - cam;
        if (center < -45 || center > width + 45) continue;
        if (lamps[file]) {
          const size = Math.round(w * perspectiveScale);
          const cx = x + w / 2;
          ctx.globalAlpha = Math.min(1, puddle * 2);
          illuminate(ctx, lamps[file], Math.round(cx - size / 2) - cam, bottomY, size, 0, cx, true);
          continue;
        }
        ctx.fillStyle = file.includes("torii") ? "#ec73bd"
          : file.includes("vending") ? "#75e9ff" : "#ffd498";
        for (let n = 0; n < 11; n++) {
          const wave = Math.sin(n * 2 + time * 4 + x);
          const radius = Math.round(Math.min(w, 84) * (0.32 - n * 0.018));
          ctx.globalAlpha = (0.29 + 0.13 * wave) * (1 - n / 12) * Math.min(1, puddle * 2);
          ctx.fillRect(center - radius + Math.round(4 * wave), bottomY + n, radius * 2, 1);
        }
      }
      // Le point d'impact devient le centre du cercle à la surface de l'eau.
      if (!leak && !rainfall) return;
      for (const drop of drops) {
        const x = drop.x - cam;
        if (x < -ground * drop.maxSlope - 8 || x > width + 8) continue;
        const { y, speed, phase } = drop;
        const drip = leak || drop.origin != null;
        const t = fract(time * speed * (drip ? 0.48 : 1.25) + phase);
        ctx.fillStyle = changeable ? palettes.rain[0] : light;
        ctx.globalAlpha = leak ? 0.62 : rainfall * (0.18 + intensity * 0.42);
        if (t < 0.67) {
          const progress = t / 0.67;
          const origin = drop.origin ?? (leak ? 26 : 72);
          const h = Math.round((y - origin) * (1 - (drip ? progress ** 2 : progress)));
          const u = x + Math.round(h * Math.min(drop.maxSlope, 0.12 + gust * 0.08));
          const len = drip ? 1 + Math.round(progress * 6) : 5;
          ctx.fillRect(u, y - h - len, 1, len);
          if (drip) ctx.fillRect(u - Number(drop.left > 0), y - h - 2, 2, 2);
        } else {
          const age = (t - 0.67) / 0.33;
          const radius = 1 + Math.round(age * 7);
          const height = Math.round(14 * age * (1 - age));
          ctx.globalAlpha *= (1 - age);
          const left = Math.min(radius, drop.left), right = Math.min(radius, drop.right);
          ctx.fillRect(x - left, y - height, 1, 1);
          ctx.fillRect(x + right, y - height, 1, 1);
          ctx.fillRect(x - left, y, left + right + 1, 1);
        }
      }
    }

    // Reflet de la scène dans les flaques. `mirror` contient la bande située
    // juste au-dessus du sol. Les flaques sont ancrées dans le monde.
    function reflect(ctx, cam, mirror, still, day) {
      const depth = 15;
      const gleam = day && (!area.scenery.panorama || area.scenery.panorama === "clinic")
        ? (day.sun * 0.43 + day.twilight * 0.48) * (1 - rainfall * 0.87) : 0;
      ctx.save();
      for (const { x, half, permanent } of water) {
        const center = x - cam;
        if (!half || center < -half - 32 || center > width + half + 32) continue;
        if (seed < 14) {
          for (const sign of [-1, 1]) {
            const edge = center + half * sign;
            for (let i = 0; i < 16; i++) {
              const s = fract(Math.sin(i * 35 + x) * 318);
              ctx.globalAlpha = 0.51;
              ctx.fillStyle = i % 3 ? "#513025" : "#b47f50";
              ctx.fillRect(edge + sign * Math.floor(i * 1.8) - 6, ground + 2 + Math.floor(s * 11), 14 - i * 0.65, 2);
            }
          }
        }
        let impulse = 0;
        if (!still) for (const mark of tracks) {
          if (!mark.liquid || Math.abs(mark.x - x) > half) continue;
          const age = (time - mark.start) / mark.life;
          if (age < 1) impulse += mark.power * (1 - age);
        }
        for (let row = 0; row < depth; row++) {
          const v = (row + 0.5) / depth * 2 - 1;
          const r = Math.round(half * Math.sqrt(1 - v * v));
          const left = Math.max(0, center - r), right = Math.min(width, center + r);
          if (right <= left) continue;
          const y = ground + 1 + row;
          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = permanent ? 0.84 : 0.35 + 0.4 * puddle;
          ctx.fillStyle = permanent ? "#0e3c4a" : "#070b16";
          ctx.fillRect(left, y, right - left, 1);
          // L'impact des gouttes et le vent décalent les lignes du reflet.
          const wave = still ? 0 : Math.round(Math.sin(row * 1.7 + time * 5 + x) * (0.6 + intensity + gust)
            + Math.sin(row * 0.92 - time * 23) * Math.min(7, impulse * 5));
          const from = Math.max(0, Math.min(width - (right - left), left + wave));
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 1 - row * 0.03;
          ctx.drawImage(mirror, from, mirror.height - 1 - row * 5, right - left, 1, left, y, right - left, 1);
          if (gleam && row % 3 !== 2) {
            const shine = center - Math.round(half * 0.63 * day.slope) + wave * 2;
            const span = Math.max(2, Math.floor(half * (0.04 + 0.09 * fract(x * 0.12 + row * 0.31))));
            const a = Math.max(left, shine - span), b = Math.min(right, shine + span);
            if (b > a) {
              ctx.globalAlpha = gleam * (1 - row / 18);
              ctx.fillStyle = day.slope > 0 ? "#ffe8a6" : "#ff9f79";
              ctx.fillRect(a, y, b - a, 1);
            }
          }
          // Tension de surface : un liseré du ciel sur le bord lointain.
          if (row < 2) {
            ctx.globalAlpha = 0.2;
            ctx.fillStyle = permanent ? "#89faff" : light;
            ctx.fillRect(left, y, right - left, 1);
          }
        }
      }
      ctx.restore();
    }

    function ripple(ctx, x, y, t, radius, color) {
      ctx.fillStyle = color;
      const r = Math.round(radius * (1 - (1 - t) ** 2));
      ctx.globalAlpha = (1 - t) * 0.89;
      ctx.fillRect(x - r, y, Math.ceil(r * 0.42), 1);
      ctx.fillRect(x + Math.floor(r * 0.58), y, Math.ceil(r * 0.42), 1);
      ctx.fillRect(x - Math.floor(r / 2), y + 2, r, 1);
    }

    function signal(kind, x, y, power = 1) {
      if (signals.length >= 16) signals.shift();
      signals.push({ kind, x: Math.round(x), y: Math.round(y), start: time, power });
    }

    function effects(ctx, cam) {
      for (const event of signals) {
        const { y, kind, power } = event;
        const x = event.x - cam;
        const contact = kind === "step" || kind === "landing";
        const t = (time - event.start) / (contact ? 0.32 : 0.86);
        if (t >= 1) continue;
        if (contact) {
          const exposed = !leak && top?.[event.x] === y;
          const soil = y === ground ? surfaceAt(event.x, "earth") : null;
          const splash = soil === "water";
          const color = splash ? palettes.rain[0] : soil === "mud" ? "#935330" : exposed ? light : "#d5bba0";
          if (splash || kind === "landing") ripple(ctx, x, y, t, 5 + power * 19, color);
          ctx.fillStyle = color;
          ctx.globalAlpha = (exposed ? 0.78 : 0.47) * (1 - t);
          for (let i = 0; i < power * 8; i++) {
            const u = Math.round((i % 2 ? 1 : -1) * (2 + (5 + i * 2) * t) + (exposed ? t * t * sway * 13 : 0));
            const h = Math.round((exposed || splash || soil === "mud" ? t * (1 - t) * 4 : t)
              * ((splash ? 12 : 4) + (i * 3) % 8) * power);
            ctx.fillRect(x + u, y - h - 1, splash ? 1 : 3, 1 + Number(splash));
          }
        } else {
          const color = kind === "fragment" ? "#ffd78b" : "#91ffdc";
          ripple(ctx, x, y, t, 36, color);
          for (let i = 0; i < 10; i++) {
            const u = Math.round(Math.sin(i * 2.4 + t * 3) * (8 + 19 * t));
            const h = Math.round((28 + 7 * (i % 5)) * (1 - (1 - t) ** 2));
            ctx.fillStyle = color;
            ctx.globalAlpha = 1 - t;
            ctx.fillRect(x + u - 2, y - h, 5, 1);
            ctx.fillRect(x + u, y - h - 2, 1, 5);
          }
        }
      }
    }

    function front(ctx, cam, broken) {
      ctx.save();
      if (settling) deposits(ctx, cam);
      if (rainfall || puddle > 0.05) splashes(ctx, cam, broken);
      if (!leak && !wet) drift(ctx, cam, true, false);
      if (rainfall) drift(ctx, cam, true, true);
      effects(ctx, cam);
      ctx.restore();
    }

    return {
      advance, lightning, rear, front, signal, propEffect, reflect, setPlatforms, disturb, drawPlants,
      surfaceAt, footprint, drawTracks, coverAt, haze, runoff, drawVines, sunbeams,
      kindle, spread, splashAt, spill,
      get hasWater() { return water.some(w => w.half); },
      // Nappes visibles : centre à l'écran, demi-largeur, intensité.
      pools: cam => water.filter(w => w.half && Math.abs(w.x - cam - width / 2) < width / 2 + w.half)
        .map(w => [w.x - cam, w.half, w.permanent ? 1 : Math.min(1, 0.35 + puddle)]),
      // Première surface sous le ciel, colonne par colonne de l'écran.
      roofs: cam => Float32Array.from({ length: width }, (_, x) => top?.[x + cam] ?? ground),
      // Points d'eau vive : x, y à l'écran, âge du choc (-1 : continu), force.
      jets(cam, limit) {
        const near = x => x > cam - 30 && x < cam + width + 30;
        const list = tracks.filter(t => t.liquid && near(t.x)).map(t => [t.x - cam, t.y, time - t.start, 0.6 + t.power]);
        for (const s of springs) if (near(s.x)) list.push([s.x - cam, s.y, -1, s.power]);
        if (rainZone && rainfall > 0.36) for (const d of drops) {
          if (d.origin != null && d.y - d.origin >= 27 && near(d.x)) list.push([d.x - cam, d.y, -1, (rainfall - 0.2) * 0.8]);
        }
        return list.slice(-limit);
      },
      get air() {
        return { light, tint, wind, sway, rainfall, intensity, kind: wet || leak ? null : kind,
          rises: kind === "embers" || kind === "spores" || kind === "sparks",
          glows: kind === "embers" || kind === "sparks" || kind === "motes" || kind === "data" || kind === "spores" };
      },
      get wet() { return rainZone && puddle > 0.23; },
      // État commun du ciel, des nuages et de l'éclairage.
      get climate() {
        const ordinal = seed + Math.floor(time / period);
        return {
          time, wind, puddle, intensity, rainfall, pressure,
          approaching: rainZone && rainfall < 0.32 && rainAt(clock + 6) > 0.48,
          cover: Math.min(1, baseCover + (pressure - 0.5) * 0.16 + (rainfall - Number(wet)) * 0.39),
          flash: flash(),
          strike: 100 + fract(ordinal * 0.618) * (width - 100),
        };
      },
      get sway() { return sway; },
      get mistShift() { return exterior ? wind * 0.65 : time * 1.8; },
    };
  }

  host.KageAtmosphere = { create, daylight, sunPosition, drawHour, plume };
})(typeof window !== "undefined" ? window : module.exports);
