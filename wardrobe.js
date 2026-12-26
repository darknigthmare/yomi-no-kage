/*
 * Tenues d'Akio et finitions d'armes. Tout est calculé à partir des dessins
 * existants : chaque pixel est rattaché à une matière (tissu, laçage, laque,
 * parement, peau), puis reteint sur une rampe de trois couleurs. Aucun effet
 * sur les dégâts, la défense ou la vitesse.
 */
(function (host) {
  "use strict";

  // Clés de déblocage : objectif de campagne ou mission FPS scellée.
  const OUTFITS = [
    { id: "voyage", name: "Dō-maru de voyage", lore: "La cuirasse sombre et le laçage rouge portés depuis le premier jour." },
    { id: "aka-oni", name: "Oni écarlate", key: "obj-forest-defeat-take-mori", lore: "Laque sang-de-bœuf et cornes de fer. Les enfants du village s'enfuient, puis reviennent.",
      cloth: ["#0d0709", "#2e1418", "#6e3630"], cord: ["#3a0508", "#cc241c", "#ff9a68"], metal: ["#1b0508", "#8e1a1e", "#ff8a63"], trim: "#d9a441", extra: "horns", aura: "ember", glow: "#ff5a26" },
    { id: "inari", name: "Messager d'Inari", key: "obj-bamboo-defeat-kumo", lore: "Blanc de riz et vermillon. Le renard n'accompagne que ceux qui ont brûlé la toile.",
      cloth: ["#52222a", "#b8402f", "#ff8f5e"], cord: ["#4a0f12", "#d9301f", "#ffa070"], metal: ["#5b5563", "#d8d0cb", "#ffffff"], trim: "#f0c260", extra: "ears", aura: "foxfire", glow: "#58c8ff" },
    { id: "yuki", name: "Garde des neiges", key: "bamboo-moon-sanctum", lore: "Un lamellaire givré offert par le sanctuaire de la lune.",
      cloth: ["#17263f", "#4d7da6", "#c9ecff"], cord: ["#24507a", "#7fc8ee", "#f0fdff"], metal: ["#33445c", "#a9c0d4", "#ffffff"], trim: "#dcefff", aura: "snow" },
    { id: "inaho", name: "Moissonneur d'or", key: "obj-fields-defeat-aka-ushi", lore: "Teinture d'indigo vert et tresses de paille, cousues par les survivants des rizières.",
      cloth: ["#10200f", "#3c5a2a", "#94a653"], cord: ["#5a3c0c", "#d8a62e", "#fff0a0"], metal: ["#1e170c", "#6b5126", "#e6c777"], trim: "#f1d27a", extra: "scarf", scarf: "#d8a62e", aura: "husk" },
    { id: "hikeshi", name: "Hikeshi de Kurokawa", key: "obj-city-defeat-engeki", lore: "La veste matelassée des pompiers, trempée avant d'entrer dans le brasier.",
      cloth: ["#0c1226", "#24365f", "#6d86b4"], cord: ["#5b1c05", "#f06a14", "#ffd27a"], metal: ["#121016", "#3c3a45", "#a39ea6"], trim: "#ffb45c", extra: "scarf", scarf: "#f06a14", aura: "ember", glow: "#ff8a30" },
    { id: "sakura", name: "Cent mille pétales", key: "city-firewatch-vault", lore: "La soie rose survit à l'incendie, roulée dans un coffre de vigie.",
      cloth: ["#3a1530", "#a94b7d", "#ffc0d9"], cord: ["#6a1f45", "#f07fae", "#ffe6ef"], metal: ["#2b1a2e", "#6e4b6c", "#e9c9dd"], trim: "#ffe0b0", extra: "scarf", scarf: "#f07fae", aura: "petal" },
    { id: "kanrei", name: "Kanrei noir et or", key: "obj-castle-defeat-kanrei", lore: "Le harnois du daimyo, repris à celui qui l'avait souillé.",
      cloth: ["#0b0a10", "#25212e", "#625a70"], cord: ["#4a3206", "#c89122", "#ffe695"], metal: ["#07070b", "#23222c", "#9b8f7a"], trim: "#ffcf5c", extra: "scarf", scarf: "#6d1330" },
    { id: "yurei", name: "Yūrei du seuil", key: "castle-yomi-threshold", lore: "Celui qui revient du Yomi laisse derrière lui un peu de sa couleur.",
      cloth: ["#0b2a34", "#2f7f86", "#aef7ec"], cord: ["#0f4b52", "#4fd6c8", "#eafff8"], metal: ["#123039", "#4c8f94", "#dbfff7"], skin: ["#1d4b52", "#7fc3bd", "#ecfffb"], trim: "#c9fff2", aura: "wisp", glow: "#54f0dc", alpha: 0.88 },
    { id: "ligne-yomi", name: "Agent de la ligne Yomi", key: "obj-modern-defeat-metro-colossus", lore: "Bandes réfléchissantes et bleu de travail du dernier service.",
      cloth: ["#10151c", "#33475a", "#8fa9bb"], cord: ["#4d4a00", "#e8dd1c", "#fffde0"], metal: ["#171a1e", "#e06a12", "#ffd9a0"], trim: "#f5f5ea" },
    { id: "kintsugi", name: "Porcelaine kintsugi", key: "modern-lab-containment", lore: "Brisée au laboratoire, recousue à l'or. Les fêlures font désormais partie du dessin.",
      cloth: ["#27374a", "#6f8ba6", "#dcebf5"], cord: ["#3b4a63", "#8fa6c0", "#eef6ff"], metal: ["#8a8e99", "#e9e8e4", "#ffffff"], trim: "#ffd66e", pattern: "cracks", glow: "#ffc84a" },
    { id: "neon-ronin", name: "Rōnin néon", key: "obj-cyber-defeat-hacker", lore: "Des fibres optiques passées dans les œillets du laçage d'origine.",
      cloth: ["#0c0820", "#2a1a58", "#7a52c8"], cord: ["#04606f", "#18e4ff", "#d8ffff"], metal: ["#0a0a16", "#2b2844", "#d05cff"], trim: "#ff4fc4", pattern: "circuit", extra: "scarf", scarf: "#ff2f9e", aura: "spark", glow: "#24d8ff" },
    { id: "sumi-e", name: "Encre sumi-e", key: "cyber-yomi-mainframe", lore: "Trois gris, un blanc, un sceau rouge. Rien de plus.",
      cloth: ["#111111", "#4b4a48", "#b8b5ae"], cord: ["#2a0a0a", "#a11e1e", "#e86a5a"], metal: ["#0b0b0b", "#6e6c68", "#f4f1e8"], skin: ["#3a3733", "#cfcabd", "#fbf8ee"], trim: "#e9e4d6", aura: "ink" },
    { id: "zero", name: "Héritier du Zéro", key: "obj-cyber-defeat-shogun-zero", lore: "Le titre est vacant. L'auréole, elle, n'a jamais appartenu au trône.",
      cloth: ["#1b0a12", "#5e1029", "#e23b57"], cord: ["#5c0010", "#ff2340", "#ffd0d0"], metal: ["#5c5a66", "#f2eeea", "#ffffff"], trim: "#ffe39a", extra: "halo", aura: "spark", glow: "#ff3654" },
  ];

  const FINISHES = [
    { id: "origine", name: "Acier d'origine", lore: "La lame telle qu'elle a été forgée." },
    { id: "damas", name: "Acier plissé", key: "obj-forest-purify-camp", lore: "Mille replis visibles sous l'huile.",
      metal: ["#1a2029", "#7d8a99", "#f4fbff"], grip: ["#17110d", "#5c4330", "#c79b6b"], pattern: "folds" },
    { id: "laque", name: "Laque vermillon", key: "obj-fields-break-spore-mill", lore: "Sept couches, un hiver de séchage.",
      metal: ["#2a0506", "#b3201c", "#ffb391"], grip: ["#0a090c", "#2a262e", "#8d8494"] },
    { id: "obsidienne", name: "Obsidienne", key: "obj-castle-purify-armory", lore: "Un éclat noir aux arêtes violettes.",
      metal: ["#050409", "#1f1a2e", "#a98bff"], grip: ["#120a18", "#43264f", "#a77ab8"], pattern: "facets" },
    { id: "braise", name: "Braise vive", key: "obj-city-ring-fire-bell", lore: "La forge ne l'a jamais tout à fait quittée.",
      metal: ["#1a0503", "#5b1f14", "#ff9a3c"], grip: ["#120a08", "#3d2018", "#9a5a35"], pattern: "embers", glow: "#ff6a1a" },
    { id: "givre", name: "Givre", key: "obj-modern-secure-sample", lore: "Le froid des cuves a gagné l'acier.",
      metal: ["#1c3b5a", "#7fc4ea", "#ffffff"], grip: ["#101c2c", "#3c5f80", "#a9d6f0"], pattern: "facets", glow: "#8fe0ff" },
    { id: "or-kintsugi", name: "Kintsugi", key: "castle-yomi-threshold", lore: "Rompue deux fois, réparée à l'or deux fois.",
      metal: ["#2b2d35", "#a9adb8", "#ffffff"], grip: ["#1b120a", "#5b4022", "#d8a950"], pattern: "cracks", glow: "#ffc84a" },
    { id: "phase", name: "Phase néon", key: "obj-cyber-calibrate-katana", lore: "Calée sur la fréquence du Yomi.",
      metal: ["#0a1030", "#2560c8", "#a8ffff"], grip: ["#14081f", "#5a1d6e", "#ff5fd0"], pattern: "circuit", glow: "#30e0ff" },
  ];

  const byId = (list, id) => list.find(entry => entry.id === id) || list[0];
  const outfit = id => byId(OUTFITS, id);
  const finish = id => byId(FINISHES, id);

  // Une clé est gagnée quand l'objectif est rempli ou le sceau posé.
  function earned(profile, entry) {
    if (!entry.key) return true;
    if (profile?.campaign?.completedObjectiveIds?.includes(entry.key)) return true;
    const mission = host.KageLevels?.campaignFpsMissions?.find(m => m.id === entry.key);
    return Boolean(mission && profile?.secrets?.[mission.secretId] === true);
  }
  function condition(entry) {
    const levels = host.KageLevels;
    const objective = levels?.campaignObjectives?.[entry.key];
    const mission = levels?.campaignFpsMissions?.find(m => m.id === entry.key);
    const act = levels?.campaignActs?.[(objective || mission)?.actId];
    if (!act) return "À découvrir dans la campagne";
    return `Acte ${act.order} · ${objective ? objective.label : `Sceau FPS · ${mission.altarObjective}`}`;
  }

  const rgb = hex => [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16));

  const shade = (hex, k) => "#" + rgb(hex).map(v => Math.min(255, Math.round(v * k)).toString(16).padStart(2, "0")).join("");

  // Matières. L'ordre des tests compte : le laçage avant la peau.
  const CLOTH = 1, CORD = 2, METAL = 3, TRIM = 4, SKIN = 5;
  function material(r, g, b, weapon) {
    const high = Math.max(r, g, b), low = Math.min(r, g, b), c = high - low;
    const s = high ? c / high : 0;
    if (weapon) return s < 0.34 && high > 46 || high > 200 ? METAL : CLOTH;
    if (high < 14) return 0;
    const h = !c ? 0 : high === r ? 60 * (((g - b) / c + 6) % 6) : high === g ? 60 * ((b - r) / c + 2) : 60 * ((r - g) / c + 4);
    if ((h < 14 || h > 338) && s > 0.55 && high > 40) return CORD;
    if (h > 185 && h < 270 && s > 0.27) return CLOTH;
    if (h >= 12 && h < 46 && s > 0.16 && high > 128) return SKIN;
    if (h >= 12 && h < 62 && s > 0.36) return TRIM;
    return METAL;
  }

  // Intensité maximale de chaque matière dans les planches d'Akio.
  const PEAK = [0, 118, 235, 215, 200, 250];
  function ramp(stops, t) {
    t = Math.min(1, Math.max(0, t));
    const [a, b, k] = t < 0.5 ? [stops[0], stops[1], t * 2] : [stops[1], stops[2], t * 2 - 1];
    return [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * k);
  }

  function stopsFor(style, weapon) {
    const dark = c => rgb(c).map(v => v * 0.16);
    const cloth = weapon ? style.grip : style.cloth;
    if (!cloth) return null;
    const list = [];
    list[CLOTH] = cloth.map(rgb);
    list[METAL] = style.metal.map(rgb);
    if (weapon) return list;
    list[CORD] = style.cord.map(rgb);
    list[TRIM] = [dark(style.trim), rgb(style.trim).map(v => v * 0.62), rgb(style.trim)];
    list[SKIN] = style.skin?.map(rgb);
    return list;
  }

  const tables = new Map();
  // Table à 18 bits : matière et teinte finale de chaque couleur source.
  function tableFor(style, weapon) {
    const key = style.id + weapon;
    if (tables.has(key)) return tables.get(key);
    const stops = stopsFor(style, weapon);
    let table = null;
    if (stops) {
      table = { colors: new Uint8Array(3 << 18), kinds: new Uint8Array(1 << 18) };
      for (let i = 0; i < 1 << 18; i++) {
        const r = (i >> 12) * 4.05, g = (i >> 6 & 63) * 4.05, b = (i & 63) * 4.05;
        const kind = material(r, g, b, weapon);
        table.kinds[i] = kind;
        const peak = weapon ? (kind === METAL ? 235 : 190) : PEAK[kind];
        const out = stops[kind] ? ramp(stops[kind], (0.5 * Math.max(r, g, b) + 0.5 * (r * 0.3 + g * 0.59 + b * 0.11)) / peak) : [r, g, b];
        table.colors.set(out, i * 3);
      }
    }
    tables.set(key, table);
    return table;
  }

  function hash(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }
  // Distance aux deux germes les plus proches : fêlures et facettes.
  function cells(x, y) {
    const cx = Math.floor(x), cy = Math.floor(y);
    let a = 9, b = 9, id = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const u = cx + i, v = cy + j;
      const d = Math.hypot(u + hash(u, v) - x, v + hash(v + 31, u) - y);
      if (d < a) { b = a; a = d; id = hash(u + 7, v); } else if (d < b) b = d;
    }
    return [b - a, id];
  }
  // Renvoie [éclat ajouté, coefficient de la couleur de base].
  const PATTERNS = {
    cracks: (x, y) => { const [e] = cells(x * 5, y * 5); return e < 0.055 ? [1, 0] : [0, 1]; },
    facets: (x, y) => { const [e, id] = cells(x * 11, y * 11); return [e < 0.04 ? 0.35 : 0, 0.72 + id * 0.5]; },
    folds: (x, y) => [0, 0.86 + 0.24 * Math.sin((y * 46 + Math.sin(x * 19) * 2.4 + Math.sin(x * 47 + y * 9) * 0.9) * 2.1)],
    embers: (x, y) => { const [e, id] = cells(x * 9, y * 9); return e < 0.09 ? [0.85 * (0.4 + id * 0.6), 0.6] : [0, 0.9]; },
    circuit: (x, y) => {
      const u = x * 14, v = y * 14, cx = Math.floor(u), cy = Math.floor(v);
      const line = hash(cx, cy) > 0.5 ? Math.abs(u - cx - 0.5) : Math.abs(v - cy - 0.5);
      return line < 0.07 && hash(cy, cx + 9) > 0.45 ? [0.9, 0.3] : [0, 1];
    },
  };

  // Chaque motif est calculé une seule fois, puis relu par les 640×960
  // pixels de chaque case.
  const TILE = 192;
  const tiles = new Map();
  function patternTile(name) {
    if (!tiles.has(name)) {
      const tile = new Float32Array(TILE * TILE * 2);
      for (let y = 0, i = 0; y < TILE; y++) for (let x = 0; x < TILE; x++, i += 2) {
        tile.set(PATTERNS[name](x / TILE, y / TILE), i);
      }
      tiles.set(name, tile);
    }
    return tiles.get(name);
  }

  // Le détourage d'origine laisse un liseré magenta. Il devient un trait
  // sombre, et les pixels isolés du fond disparaissent.
  function cleanFringe(data, w, h) {
    const clear = (x, y) => x < 0 || y < 0 || x >= w || y >= h || data[(y * w + x) * 4 + 3] < 40;
    let changed = 0;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      if (data[i + 3] < 40) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (Math.min(r, b) - g < 22 || Math.min(r, b) < g * 1.45) continue;
      let edge = false;
      for (let d = 1; d <= 3 && !edge; d++) edge = clear(x - d, y) || clear(x + d, y) || clear(x, y - d) || clear(x, y + d);
      if (!edge) continue;
      const v = (r + g + b) * 0.1;
      data[i] = 10 + v * 0.45;
      data[i + 1] = 8 + v * 0.35;
      data[i + 2] = 14 + v * 0.55;
      changed++;
    }
    return changed;
  }

  function recolor(data, w, h, style, weapon = false) {
    const table = tableFor(style, weapon);
    if (!table) return false;
    const pattern = style.pattern && patternTile(style.pattern);
    const accent = style.glow ? rgb(style.glow) : [255, 255, 255];
    const unit = (TILE - 1) / Math.max(w, h);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      if (data[i + 3] < 8) continue;
      const k = (data[i] >> 2) << 12 | (data[i + 1] >> 2) << 6 | data[i + 2] >> 2;
      const kind = table.kinds[k];
      if (!kind) continue;
      let r = table.colors[k * 3], g = table.colors[k * 3 + 1], b = table.colors[k * 3 + 2];
      if (pattern && kind === METAL) {
        const p = ((y * unit | 0) * TILE + (x * unit | 0)) * 2;
        const add = pattern[p], keep = pattern[p + 1];
        const lit = add * (0.45 + 0.55 * Math.min(1, Math.max(data[i], data[i + 1], data[i + 2]) / 130));
        r = r * keep + accent[0] * lit;
        g = g * keep + accent[1] * lit;
        b = b * keep + accent[2] * lit;
      }
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
    return true;
  }

  // Agrandissement ×2 qui suit les diagonales (règle xBR de Hyllian).
  // Les aplats restent nets, seuls les escaliers sont adoucis.
  function upscale(source, w, h) {
    const src = new Uint32Array(source.buffer, source.byteOffset, w * h);
    const out = new Uint8ClampedArray(w * h * 16);
    const dst = new Uint32Array(out.buffer);
    const at = (x, y) => src[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
    const gap = (p, q) => {
      if (p === q) return 0;
      const pa = p >>> 24, qa = q >>> 24;
      if (pa < 40 && qa < 40) return 0;
      if (pa < 40 || qa < 40) return 400;
      const r = (p & 255) - (q & 255), g = (p >> 8 & 255) - (q >> 8 & 255), b = (p >> 16 & 255) - (q >> 16 & 255);
      return Math.abs(r * 0.3 + g * 0.59 + b * 0.11) * 1.6 + Math.abs(r - g) * 0.4 + Math.abs(b - g) * 0.4;
    };
    const mix = (p, q) => {
      const pa = p >>> 24, qa = q >>> 24;
      if (qa < 40) return pa < 40 ? 0 : (p & 0xffffff | (pa >> 1) << 24) >>> 0;
      if (pa < 40) return (q & 0xffffff | (qa >> 1) << 24) >>> 0;
      return (((p >>> 1) & 0x7f7f7f7f) + ((q >>> 1) & 0x7f7f7f7f) | 0x80000000) >>> 0;
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const e = at(x, y), o = (y * 2) * w * 2 + x * 2;
      dst[o] = dst[o + 1] = dst[o + w * 2] = dst[o + w * 2 + 1] = e;
      const n = at(x, y - 1), s = at(x, y + 1), l = at(x - 1, y), r = at(x + 1, y);
      if (e === n && e === s && e === l && e === r) continue;
      for (let c = 0; c < 4; c++) {
        const sx = c & 1 ? 1 : -1, sy = c & 2 ? 1 : -1;
        const f = sx > 0 ? r : l, v = sy > 0 ? s : n;
        if (f === e || v === e) continue;
        const oppositeX = sx > 0 ? l : r, oppositeY = sy > 0 ? n : s;
        const corner = at(x + sx, y + sy);
        const along = gap(e, at(x + sx, y - sy)) + gap(e, at(x - sx, y + sy)) + gap(corner, at(x + 2 * sx, y)) + gap(corner, at(x, y + 2 * sy)) + 4 * gap(v, f);
        const across = gap(v, oppositeX) + gap(v, at(x + sx, y + 2 * sy)) + gap(f, at(x + 2 * sx, y + sy)) + gap(f, oppositeY) + 4 * gap(e, corner);
        if (along < across) dst[o + (sx > 0 ? 1 : 0) + (sy > 0 ? w * 2 : 0)] = mix(e, gap(e, f) <= gap(e, v) ? f : v);
      }
    }
    return out;
  }

  // Dessins dérivés, remplacés du plus ancien au plus récent au-delà
  // d'environ 90 Mo. Un dessin illisible (file://) garde sa source.
  const BUDGET = 23e6;
  const derived = new Map();
  let spent = 0;
  const imageIds = new WeakMap();
  let nextId = 0;
  function derive(image, key, x, y, w, h, work, scale = 1, limit = Infinity) {
    if (!imageIds.has(image)) imageIds.set(image, ++nextId);
    const id = `${imageIds.get(image)}/${key}`;
    const known = derived.get(id);
    if (known !== undefined) {
      derived.delete(id);
      derived.set(id, known);
      return known;
    }
    let result = null;
    const [sw, sh] = [w, h];
    const shrink = Math.min(1, limit / Math.max(w, h));
    w = Math.round(w * shrink);
    h = Math.round(h * shrink);
    try {
      let c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const context = c.getContext("2d", { willReadFrequently: true });
      context.imageSmoothingQuality = "high";
      context.drawImage(image, x, y, sw, sh, 0, 0, w, h);
      const frame = context.getImageData(0, 0, w, h);
      work(frame.data, w, h);
      if (scale === 2) {
        c = document.createElement("canvas");
        c.width = w * 2;
        c.height = h * 2;
        c.getContext("2d").putImageData(new ImageData(upscale(frame.data, w, h), w * 2, h * 2), 0, 0);
      } else {
        // Copie sans relecture fréquente, donc conservée côté carte graphique.
        c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        c.getContext("2d").putImageData(frame, 0, 0);
      }
      // Même interface qu'une image chargée pour les mesures et les tests.
      Object.assign(c, { naturalWidth: c.width, naturalHeight: c.height, complete: true, src: image.src, kageScenerySource: image });
      result = c;
      spent += c.width * c.height;
    } catch { /* Pixels protégés : garder le dessin d'origine. */ }
    derived.set(id, result);
    for (const [old, canvas] of derived) {
      if (spent <= BUDGET || old === id) break;
      derived.delete(old);
      if (canvas) spent -= canvas.width * canvas.height;
    }
    return result;
  }

  // Une case d'animation, nettoyée, reteinte et agrandie si besoin.
  // `patient` étale le travail : une seule case neuve par image affichée,
  // les autres gardent leur dessin d'origine en attendant leur tour.
  let lastFresh = -Infinity;
  function frame(image, index, style = null, scale = 1, patient = false) {
    if (patient && !derived.has(`${imageIds.get(image)}/${index}/${style?.id || ""}/${scale}`)) {
      const now = performance.now();
      if (now - lastFresh < 30) return null;
      lastFresh = now;
    }
    const x = Math.round(index * image.naturalWidth / 6);
    const w = Math.round((index + 1) * image.naturalWidth / 6) - x;
    return derive(image, `${index}/${style?.id || ""}/${scale}`, x, 0, w, image.naturalHeight, (data, fw, fh) => {
      cleanFringe(data, fw, fh);
      if (style) recolor(data, fw, fh, style);
    }, scale);
  }

  // Arme entière, reteinte et retournée si sa poignée est à droite.
  function weaponBitmap(image, style, mirror, limit = 900) {
    if (!style?.metal && !mirror) return image;
    return derive(image, `w/${style?.id || ""}/${mirror}/${limit}`, 0, 0, image.naturalWidth, image.naturalHeight, (data, w, h) => {
      if (mirror) {
        const px = new Uint32Array(data.buffer);
        for (let y = 0; y < h; y++) px.subarray(y * w, (y + 1) * w).reverse();
      }
      if (style?.metal) recolor(data, w, h, style, true);
    }, 1, limit) || image;
  }

  // Couleurs des articulations dessinées trait par trait.
  const singles = new Map();
  function tint(hex, style) {
    if (!style?.cloth || hex.length < 7) return hex;
    const key = style.id + hex;
    if (!singles.has(key)) {
      const [r, g, b] = rgb(hex);
      const { colors, kinds } = tableFor(style, false);
      const k = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2;
      // Les traits orangés sont ici du parement, jamais de la peau.
      const c = kinds[k] === SKIN ? rgb(style.trim).map(v => v * Math.max(r, g, b) / 255) : colors.subarray(k * 3, k * 3 + 3);
      singles.set(key, "#" + Array.from(c, v => Math.round(v).toString(16).padStart(2, "0")).join("") + hex.slice(7));
    }
    return singles.get(key);
  }
  function tintSkin(hex, style) {
    if (!style?.skin) return hex;
    const [r, g, b] = rgb(hex);
    return `rgb(${ramp(style.skin.map(rgb), Math.max(r, g, b) / 250).map(Math.round)})`;
  }

  // Position du casque par rapport aux pieds, relevée sur chaque case des
  // planches 2D d'Akio : x, y, inclinaison en degrés.
  const HEADS = {
    idle: [[1, -55], [1, -55], [1, -56], [1, -56], [1, -55], [1, -55]],
    move: [[-2, -61], [30, -51, 15], [26, -57], [2, -61], [35, -51], [-4, -62]],
    sprint: [[20, -48], [22, -46, 15], [19, -49], [18, -49], [21, -47, 15], [19, -51, 15]],
    jump: [[17, -52], [10, -55], [13, -57], [11, -54], [14, -33], [3, -55]],
    attack: [[5, -61], [12, -56], [18, -57], [19, -59], [19, -48, 15], [5, -59]],
    combo2: [[4, -56], [9, -50], [11, -51], [7, -56], [3, -59], [4, -56]],
    combo3: [[6, -55], [9, -56], [17, -54], [21, -48], [15, -54], [5, -57]],
    counter: [[3, -55], [6, -55], [14, -52], [16, -51], [16, -46, 15], [2, -53]],
    heavy: [[5, -55], [12, -59], [15, -57], [18, -55], [19, -48, 15], [4, -56]],
    guard: [[0, -56], [0, -56], [1, -56], [1, -56], [0, -56], [1, -56]],
    parry: [[2, -55], [2, -56], [8, -54], [9, -55], [4, -57], [1, -56]],
    dodge: [[1, -56], [16, -44], [30, -33], [29, -26], [17, -43], [1, -55]],
    draw: [[0, -56], [3, -54, 15], [6, -51], [4, -53], [1, -54], [1, -56]],
    stow: [[1, -55], [3, -54], [8, -52, 15], [7, -50, 15], [4, -52, 15], [3, -54, 15]],
    interact: [[0, -56], [3, -54, 15], [7, -50, 15], [7, -49, 15], [2, -54], [1, -56]],
    hurt: [[2, -64, 15], [-19.5, -61.5, -30], [-29.5, -57.5, -30], [13, -58, 15], [7, -64, 15], [-1, -65]],
    stagger: [[0, -56], [-15.5, -56.5, -30], [-18, -56, -50], [6.5, -47.5, 30], [3, -54], [1, -55]],
    death: [[-14.5, -69.5, -30], [13.5, -48.5, 30], [17, -38, 30], [-18, -38, 0], [-33, -16, -90], [-35, -12, -90]],
  };
  const headFor = (animation, frame) => HEADS[animation]?.[Math.floor(frame) % 6] || HEADS.idle[0];

  // Parures dessinées autour du casque, dont le centre est l'origine.
  // `mark(couleur, x, y, l, h)` pose un trait dans la vue et dans le relief.
  function drawExtra(mark, style, behind, time = 0, wind = 0) {
    const glow = style.glow || style.trim;
    if (behind && style.extra === "halo") {
      for (let i = 0; i < 36; i++) {
        const a = i / 36 * Math.PI * 2 + time * 0.25, ray = i % 3 === 0;
        const d = ray ? 16.5 : 14;
        mark(ray ? "#fff3d0" : i % 2 ? glow : style.trim, Math.cos(a) * d - 1.5, Math.sin(a) * d - 1.5, ray ? 2 : 1.4, ray ? 2 : 1.4);
      }
    }
    if (behind && style.scarf) {
      // Deux pans : ils tombent à l'arrêt et se couchent dans la course.
      const [dark, mid, light] = [0.4, 0.8, 1.15].map(k => shade(style.scarf, k));
      for (const [tail, size] of [[1, 11], [0, 15]]) for (let i = 0; i < size; i++) {
        const k = i / size;
        const wave = Math.sin(time * (3 + wind * 5) - i * 0.62 + tail * 1.7) * (0.5 + k * 2.4);
        const x = -6 - i * (1.05 + wind * 0.95), y = 9 + tail * 2 + i * (1.35 - wind * 1.1) + wave;
        mark(dark, x - 0.6, y - 0.6, 3.2, 4.2);
        mark(tail ? mid : i % 5 === 4 ? light : mid, x, y, 2.2, 3);
        if (!tail) mark(light, x, y, 2.2, 0.8);
      }
    }
    if (behind) return;
    if (style.scarf) {
      for (const [x, y, w, k] of [[-6, 6.2, 5, 1.1], [-5.5, 7.4, 7.5, 0.95], [-4.5, 8.6, 7.5, 0.8], [-3, 9.8, 5, 0.55]]) {
        mark("#120c12", x - 0.6, y, w + 1.2, 1.7);
        mark(shade(style.scarf, k), x, y, w, 1.2);
      }
    }
    if (style.extra === "horns") {
      for (const [side, bone] of [[-4, "#9c7a52"], [2, "#f0dcae"]]) for (let i = 0; i < 7; i++) {
        const x = side - i * 0.55 + i * i * 0.09, y = -6 - i * 1.55, w = 3.4 - i * 0.4;
        mark("#1a0b0c", x - 0.6, y - 0.4, w + 1.2, 2.2);
        mark(i > 4 ? "#fff6dc" : bone, x, y, w, 1.7);
      }
    }
    if (style.extra === "ears") {
      for (const x of [-6, 1]) for (let i = 0; i < 6; i++) {
        const w = 5.4 - i * 0.85;
        mark("#2b1a22", x + i * 0.3 - 0.6, -7.5 - i * 1.3, w + 1.2, 1.9);
        mark("#fbf4ec", x + i * 0.3, -7.3 - i * 1.3, w, 1.4);
        if (i < 4) mark("#d9443a", x + i * 0.3 + 1.6, -7.3 - i * 1.3, Math.max(0.6, w - 3), 1.4);
      }
    }
  }

  // Couleur, montée en pixels par seconde, dérive, taille.
  const AURAS = {
    ember: [["#ff5a1e", "#ffb347", "#ffe9a0"], 22, 5, 1.2],
    foxfire: [["#3aa8ff", "#8fe4ff", "#eaffff"], 9, 9, 2.2],
    snow: [["#ffffff", "#cfeaff"], -13, 7, 1.3],
    husk: [["#e8bf55", "#fff0a8"], -10, 9, 1.2],
    petal: [["#ff9cc4", "#ffd7e6"], -12, 12, 1.8],
    wisp: [["#39e0cc", "#b8fff4"], 15, 6, 1.7],
    spark: [["#5ff2ff", "#ff6ad8", "#ffffff"], 30, 3, 1],
    ink: [["#0a0a0c", "#2a2a30"], 8, 4, 2],
  };
  // Une dizaine de grains autour du corps, posés aux pieds de l'origine.
  function drawAura(target, style, time, height = 62, spread = 17) {
    const aura = AURAS[style.aura];
    if (!aura) return;
    const [colors, rise, drift, size] = aura;
    const alpha = target.globalAlpha;
    for (let i = 0; i < 11; i++) {
      const seed = hash(i, 3);
      const life = (time * Math.abs(rise) / height * (0.7 + seed * 0.6) + hash(i, 9)) % 1;
      const y = rise > 0 ? -life * height : -height + life * height;
      const x = (seed * 2 - 1) * spread + Math.sin(time * 2 + i * 2.1) * drift * 0.4;
      const s = size * (0.6 + 0.7 * hash(i, 5));
      target.globalAlpha = alpha * Math.sin(life * Math.PI) * 0.9;
      target.fillStyle = colors[i % colors.length];
      target.fillRect(x, y, s, s * (style.aura === "ember" || style.aura === "spark" ? 1.8 : 1));
    }
    target.globalAlpha = alpha;
  }

  // Aperçu du dōjō : corps, parure et aura dans un petit canvas.
  function preview(target, sheet, style, time = 0) {
    const { width, height } = target.canvas;
    target.clearRect(0, 0, width, height);
    const body = frame(sheet, 0, style.cloth ? style : null, 2);
    target.save();
    target.imageSmoothingEnabled = false;
    target.translate(width / 2, height - 6);
    target.scale(height / 80, height / 80);
    const [x, y] = HEADS.idle[0];
    const mark = (color, ...rect) => { target.fillStyle = color; target.fillRect(...rect); };
    const extra = behind => {
      target.save();
      target.translate(x, y);
      drawExtra(mark, style, behind, time, 0.15);
      target.restore();
    };
    extra(true);
    target.globalAlpha = style.alpha || 1;
    if (body) target.drawImage(body, -48, -80, 96, 80);
    else target.drawImage(sheet, 0, 0, sheet.naturalWidth / 6, sheet.naturalHeight, -48, -80, 96, 80);
    target.globalAlpha = 1;
    extra(false);
    drawAura(target, style, time);
    target.restore();
  }

  host.KageWardrobe = Object.freeze({
    outfits: Object.freeze(OUTFITS), finishes: Object.freeze(FINISHES), outfit, finish, earned, condition,
    material, cleanFringe, recolor, upscale, frame, weaponBitmap, tint, tintSkin,
    headFor, drawExtra, drawAura, preview,
  });
})(typeof window !== "undefined" ? window : module.exports);
