/*
 * Les passages hauts prolongent les dix-sept foyers. Le sol, la maçonnerie
 * et le mobilier de l'étage sont indépendants du plan de combat d'origine.
 */
(() => {
  "use strict";
  // Titre, souvenir, teinte, mécanisme et ordonnées des trois balcons.
  // Une coordonnée négative place le balcon au nord de la galerie.
  const HALLS = {
    "contaminated-sanctuary": ["Coursive des offrandes", "Amulette fendue", 0, 0, -4, 3, -5],
    "kurokawa-donjon": ["Chemin de ronde du clan", "Écaille de bronze", 4, 2, 4, -5, 3],
    "kurokawa-sick-house": ["Grenier des simples", "Trousse de soin", 3, 1, -3, -5, 4],
    "market-road-shrine": ["Galerie des pèlerins", "Cloche de bois", 1, 0, 3, -4, -5],
    "daimyo-archive": ["Bibliothèque haute", "Charte du daimyō", 4, 1, -5, 5, -4],
    "forest-root-heart": ["Passerelle des racines", "Graine de cèdre", 0, 0, 3, -5, 5],
    "bamboo-moon-sanctum": ["Belvédère lunaire", "Miroir de rosée", 1, 2, -3, 4, -5],
    "fields-granary-cellar": ["Silo des semences", "Épi fossile", 2, 1, 4, 5, -4],
    "city-firewatch-vault": ["Tour des guetteurs", "Mèche de cuivre", 3, 0, -5, 3, 4],
    "castle-yomi-threshold": ["Loge des anciens", "Cachet des gardes", 4, 2, 5, -4, 4],
    "modern-lab-containment": ["Pont technique", "Flacon témoin", 5, 3, -4, 5, -3],
    "cyber-yomi-mainframe": ["Cœur de la matrice", "Carte optique", 6, 3, 5, -4, -3],
    "rescue-watchfire": ["Beffroi du camp", "Tison d’ambre", 0, 1, -3, 5, 4],
    "rescue-wind": ["Jardin suspendu", "Corde de soie", 1, 2, 4, -3, 5],
    "rescue-mill": ["Écluse supérieure", "Roue dentée", 2, 1, -5, 4, -3],
    "rescue-platform": ["Poste d’aiguillage", "Billet de secours", 5, 2, 5, 3, -4],
    "rescue-relay": ["Antenne du maglev", "Archive des voix", 6, 3, -4, -3, 5],
  };
  const names = ["Soleil", "Lune", "Étoile"];
  const weights = [2, 3, 5];
  const signals = [3, 5, 7];
  const dots = mask => [4, 2, 1].map(n => mask & n ? "●" : "○").join("");
  const key = id => "height:" + id;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const cyan = "#72f6ff", gold = "#ffc267", green = "#85ffc0";
  const tint = ["#fc9753", "#80e7ba", "#f0ca70", "#ff8c56", "#db90ed", "#70d6ff", "#ff69e6"];
  const width = 19, height = 15, gate = 14;
  const access = new WeakMap();

  function journal(decisions) {
    return Object.entries(HALLS).map(([id, [title, token]]) => ({
      title, token, state: decisions[key(id)] || "",
    }));
  }

  // Un renfoncement accessible de la salle d'origine, hors des interactions
  // réservées à l'autel, aux lanternes, au coffre et à la sortie de secours.
  function landing(m) {
    if (!m || !HALLS[m.id] || m.definition.crest) return null;
    if (access.has(m)) return access.get(m);
    const map = m.definition.map || m.map;
    const floor = (x, y) => ["0", "3"].includes(map[y]?.[x]);
    const [sx, sy] = m.definition.start;
    const open = [[Math.floor(sx), Math.floor(sy)]];
    const seen = new Set();
    let best = null, score = -Infinity;
    for (let i = 0; i < open.length; i++) {
      const [x, y] = open[i];
      const id = y * map[0].length + x;
      if (seen.has(id)) continue;
      seen.add(id);
      let wall;
      for (const [dx, dy] of [[1, 0], [0, -1], [0, 1], [-1, 0]]) {
        if (floor(x + dx, y + dy)) open.push([x + dx, y + dy]);
        else if (x + dx !== m.breach?.x || y + dy !== m.breach?.y) wall = [dx, dy];
      }
      if (!wall) continue;
      const start = { x: x + 0.5, y: y + 0.5 };
      const d = Math.hypot(sx - start.x, sy - start.y);
      if (d < 2.2 || dist(m.altar, start) < 2.8 || m.detour && dist(m.detour, start) < 1.8
          || m.lanterns.some(a => dist(a, start) < 1.8)) continue;
      const value = -Math.abs(d - 4.3) - Math.abs(y - sy) * 0.05;
      if (value <= score) continue;
      score = value;
      best = { x: start.x + wall[0] * 0.32, y: start.y + wall[1] * 0.32,
        start, heightEntrance: true, title: HALLS[m.id][0] };
    }
    access.set(m, best);
    return best;
  }

  // Les puits sont infranchissables, mais la vue et le son traversent le
  // vide. Les piliers et la grille arrêtent les deux types de rayons.
  function acousticMap(h) {
    return h.cells.map((row, y) => row.map((d, x) => {
      const outer = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      const column = !d && (x % 4 === 2 && (y === 4 || y === 10)
        || x === gate && Math.abs(y - 7) === 1);
      return outer || column || x === gate && !h.solved ? "1" : "0";
    }));
  }

  function build(m) {
    const [title, token, color, kind, ...arms] = HALLS[m.id];
    const seed = Object.keys(HALLS).indexOf(m.id);
    const state = window.KageSave.load().decisions[key(m.id)];
    const solved = state === "open" || state === "found";
    const cells = Array.from({ length: height }, () => Array(width).fill(null));
    const spine = x => 7 + (x >= 6 && x <= 10 ? (seed % 3 - 1) : 0);
    const level = x => Math.min(7, Math.floor((x - 1) / 2)) * 0.19;
    const deck = (x, y, z) => { cells[y][x] = { x, y, z }; };
    for (let x = 1; x < width - 1; x++) {
      const reach = x < 4 || x > gate ? 2 : x === gate ? 0 : (x + seed) % 4 === 0 ? 0 : 1;
      for (let y = spine(x) - reach; y <= spine(x) + reach; y++) deck(x, y, level(x));
      // Les virages ont toujours un appui commun aux deux volées.
      if (spine(x) !== spine(x - 1)) deck(x, spine(x - 1), level(x));
    }
    const nodes = arms.map((offset, n) => {
      const x = 4 + n * 4;
      const end = 7 + offset;
      const dir = Math.sign(offset);
      for (let j = 0; j <= Math.abs(end - spine(x)); j++) {
        const y = spine(x) + dir * j;
        const z = level(x) + Math.max(0, j - 1) * 0.16;
        deck(x, y, z);
        if (y === end || ((seed + n) % 2 && j > 1)) {
          deck(x - 1, y, z);
          deck(x + 1, y, z);
        }
      }
      return { x: x + 0.5, y: end + 0.5, z: cells[end][x].z, n };
    });
    const h = {
      id: m.id, seed, title, token, color, kind, cells, nodes, solved, found: state === "found",
      origin: { x: 1.5, y: 7.5, z: 0 }, chest: { x: 16.5, y: 7.5, z: level(16) },
      player: { x: 2.25, y: 7.5, angle: 0, z: 0 }, time: 0, foot: 0, next: 0, mask: 0,
      target: kind === 1 ? [5, 7, 8][seed % 3] : [1, 4, 6, 2, 3][seed % 5],
      order: [0, 1, 2].map(n => (seed + (seed % 2 ? 2 : 1) * n) % 3),
      pointers: [0, 1, 2].map(n => 1 + (seed + n) % 3),
      message: "", timer: 0,
    };
    h.map = acousticMap(h);
    if (!state) remember(h, "visited");
    return h;
  }

  function remember(h, state) {
    const p = window.KageSave.load();
    if (p.decisions[key(h.id)] === "found") {
      h.found = true;
      return false;
    }
    if (state === "found") {
      if (p.currencies.tamahagane >= window.KageSave.currencyLimits.tamahagane) return false;
      p.currencies.tamahagane++;
    }
    p.decisions[key(h.id)] = state;
    window.KageSave.save(p);
    return true;
  }

  function active(h, n) {
    if (h.solved) return true;
    if (h.kind === 0) return h.order.indexOf(n) < h.next;
    if (h.kind === 2) return h.pointers[n] === 0;
    return Boolean(h.mask & (1 << n));
  }

  function at(h) {
    const p = h.player;
    if (dist(p, h.origin) < 0.93) return { label: "Redescendre" };
    if (h.solved && dist(p, h.chest) < 1.13) return { label: h.found ? h.token : "Fouiller le coffre", treasure: true };
    if (h.solved) return null;
    const n = h.nodes.findIndex(a => dist(a, p) < 1.11 && Math.abs(a.z - p.z) < 0.35);
    if (n < 0) return null;
    return { n, label: [
      "Allumer · " + names[n],
      (active(h, n) ? "Enlever " : "Poser ") + weights[n] + " unités",
      "Orienter la lentille",
      "Inverser " + dots(signals[n]),
    ][h.kind] };
  }

  function sum(h) {
    return weights.reduce((s, v, n) => s + (h.mask & 1 << n ? v : 0), 0);
  }

  function objective(h) {
    if (h.found) return h.token + " · V pour redescendre";
    if (h.solved) return "Grille ouverte · Rejoins le coffre doré";
    return [
      h.order.map((n, k) => (k < h.next ? "✓ " : "") + names[n]).join(" → "),
      "Offrandes " + sum(h) + " / " + h.target + " · Combine deux poids",
      "Oriente les trois lentilles vers le haut",
      "Signal " + dots(h.mask) + " · Reproduis " + dots(h.target),
    ][h.kind];
  }

  function interact(h, play) {
    const action = at(h);
    if (!action) {
      h.timer = 1.5;
      h.message = "Approche un repère · V pour redescendre";
      return;
    }
    if (action.treasure) {
      if (remember(h, "found")) {
        h.found = true;
        h.message = h.token + " · +1 tamahagane";
        h.timer = 3;
        play("playPickup");
      } else if (!h.found) {
        h.message = "Réserve pleine · Reviens chercher le tamahagane";
        h.timer = 3;
      }
      return;
    }
    const n = action.n;
    if (n == null) return true;
    h.timer = 0;
    if (h.kind === 0) {
      if (h.order[h.next] !== n) {
        h.next = 0;
        h.timer = 1.6;
        h.message = "Ordre rompu · Recommence au premier signe";
      } else h.solved = ++h.next === 3;
    } else if (h.kind === 1) {
      h.mask ^= 1 << n;
      h.solved = sum(h) === h.target;
    } else if (h.kind === 2) {
      h.pointers[n] = (h.pointers[n] + 1) % 4;
      h.solved = h.pointers.every(v => v === 0);
    } else {
      h.mask ^= signals[n];
      h.solved = h.mask === h.target;
    }
    if (h.solved) {
      h.map = acousticMap(h);
      remember(h, "open");
    }
    play("playObjectiveCue", h.solved ? "height-vault" : "mechanism");
  }

  function walk(h, dt, forward, strafe, turn, sprint, still, play) {
    if (!still) h.time += dt;
    h.timer = Math.max(0, h.timer - dt);
    const p = h.player;
    p.angle += turn * dt * 1.9;
    const speed = (sprint ? 3.2 : 2.25) * dt / Math.max(1, Math.hypot(forward, strafe));
    const dx = (Math.cos(p.angle) * forward - Math.sin(p.angle) * strafe) * speed;
    const dy = (Math.sin(p.angle) * forward + Math.cos(p.angle) * strafe) * speed;
    const cell = (x, y) => h.cells[Math.floor(y)][Math.floor(x)];
    const allowed = (x, y) => {
      const here = cell(p.x, p.y);
      for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) {
        const d = cell(x + a, y + b);
        if (!d || d.x === gate && !h.solved || Math.abs(d.z - here.z) > 0.21) return false;
      }
      return true;
    };
    const x = p.x, y = p.y;
    if (dx && allowed(x + dx, y)) p.x += dx;
    if (dy && allowed(p.x, y + dy)) p.y += dy;
    const z = cell(p.x, p.y).z;
    p.z += (z - p.z) * (still ? 1 : Math.min(1, dt * 15));
    h.foot += Math.hypot(p.x - x, p.y - y);
    if (h.foot > 0.78) {
      play("playFootstep", h.color >= 5 ? "metal" : "wood");
      h.foot -= 0.78;
    }
  }

  // Garde un tampon de profondeur par pixel. Une poutre ajourée, un bord
  // de dalle et le sol à l'arrière peuvent partager le même rayon.
  const W = 400, H = 225, focal = 255, horizon = 103;
  const depth = new Float32Array(W * H);
  let frame;
  function geometry(h, textures) {
    if (!frame) {
      const canvas = document.createElement("canvas");
      canvas.width = W; canvas.height = H;
      const c = canvas.getContext("2d", { alpha: false });
      frame = { canvas, c, data: c.createImageData(W, H) };
    }
    const pixels = frame.data.data;
    const player = h.player;
    const eye = player.z + 0.62;
    const cos = Math.cos(player.angle), sin = Math.sin(player.angle);
    const neon = h.color >= 5;
    const color = parseInt(tint[h.color].slice(1), 16);
    const red = color >> 16, green = color >> 8 & 255, blue = color & 255;
    const [ground, brick, wood, panel] = textures;
    let col;
    depth.fill(100);
    function paint(y, d, texture, u, v, light, glow = 0) {
      const pixel = col + y * W;
      if (d >= depth[pixel] || d < 0.025) return;
      depth[pixel] = d;
      const slot = pixel * 4;
      const tx = ((Math.floor(v * 128) & 127) * 128 + (Math.floor(u * 128) & 127)) * 4;
      const haze = Math.min(1, d * 0.054);
      const shade = light * (1 - 0.8 * haze);
      const fog = haze * 0.09 + glow * (1 - 0.68 * haze);
      pixels[slot] = (texture ? texture[tx] : 42) * shade + red * fog + 5;
      pixels[slot + 1] = (texture ? texture[tx + 1] : 36) * shade + green * fog + 6;
      pixels[slot + 2] = (texture ? texture[tx + 2] : 48) * shade + blue * fog + 15;
      pixels[slot + 3] = 255;
    }
    function face(d, u, bottom, top, tex, light, kind = "") {
      const start = Math.max(0, Math.ceil(horizon + (eye - top) * focal / d));
      const end = Math.min(H, Math.ceil(horizon + (eye - bottom) * focal / d));
      const edge = u < 0.055 || u > 0.945;
      for (let y = start; y < end; y++) {
        const z = eye - (y - horizon) * d / focal;
        let l = light, glow = 0;
        if (kind === "rail") {
          if (!edge && z < top - 0.048 && z > bottom + 0.02) continue;
          glow = z > top - 0.015 ? 0.7 : 0;
        } else if (kind === "wall") {
          const cross = z - Math.floor(z) < 0.06;
          if (edge || cross) l *= 0.38;
          if (neon && edge && u > 0.028 && u < 0.045) glow = 0.7;
          if (!neon && u > 0.36 && u < 0.64 && z > 1.4 && z < 2.0) {
            l = 0.35;
            glow = (z * 11 % 1 < 0.12 ? 0.45 : 1.04);
          }
        } else if (kind === "gate") {
          if ((u * 9) % 1 < 0.25) glow = 0.85;
          else if (z - bottom > 0.19 && top - z > 0.19) l *= 0.33;
        } else if (top - z < 0.023) glow = 0.48;
        paint(y, d, tex, u, -z, l, glow);
      }
    }
    for (col = 0; col < W; col++) {
      const offset = (col + 0.5 - W / 2) / focal;
      const dx = cos - sin * offset, dy = sin + cos * offset;
      const ax = Math.abs(1 / dx), ay = Math.abs(1 / dy);
      const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
      let x = Math.floor(player.x), y = Math.floor(player.y);
      let tx = ax * (sx > 0 ? x + 1 - player.x : player.x - x);
      let ty = ay * (sy > 0 ? y + 1 - player.y : player.y - y);
      let near = 0.001;
      for (let n = 0; n < 38; n++) {
        const here = h.cells[y]?.[x];
        const high = here?.z ?? -1.6;
        const far = Math.min(tx, ty);
        const dist = (eye - high) * focal;
        if (dist > 0) {
          const a = Math.max(horizon + 1, Math.ceil(horizon + dist / far));
          const b = Math.min(H, Math.ceil(horizon + dist / near));
          for (let j = a; j < b; j++) {
            const d = dist / (j - horizon);
            const u = player.x + dx * d, v = player.y + dy * d;
            const rim = u % 1 < 0.024 || v % 1 < 0.024;
            if (here) {
              const stripe = Math.abs(v - 7.5) < 0.036 && Math.floor(u * 2) % 3;
              paint(j, d, ground, u, v, rim ? 0.65 : 1.05, stripe ? 0.56 : 0);
            } else paint(j, d, brick, u / 2, v / 2, 0.18, 0.08 + 0.05 * Math.sin(2 * u + 2 * v + h.time));
          }
        }
        // Un plafond haut au-dessus des puits. Les caissons sont alignés
        // sur les poutres du mur et ne suivent pas la rotation du joueur.
        const ceil = (3.15 - eye) * focal;
        const start = Math.max(0, Math.ceil(horizon - ceil / near));
        const end = Math.min(horizon, Math.ceil(horizon - ceil / far));
        for (let j = start; j < end; j++) {
          const d = ceil / (horizon - j);
          const u = player.x + dx * d, v = player.y + dy * d;
          const rail = Math.abs(v % 2 - 1) < 0.045;
          paint(j, d, wood, u, v, 0.58, rail ? 0.38 : 0);
        }
        const side = tx < ty;
        if (side) { x += sx; tx += ax; } else { y += sy; ty += ay; }
        const u = (side ? player.y + dy * far : player.x + dx * far) % 1;
        const incoming = h.cells[y]?.[x];
        if (h.map[y][x] === "1") {
          const locked = !h.solved && x === gate;
          const column = x > 0 && y > 0 && x < width - 1 && y < height - 1;
          face(far, u, -1.61, 3.16, locked ? panel : column ? wood : brick,
            side ? 1.05 : 0.82, locked ? "gate" : "wall");
          break;
        }
        if (side && x % 4 === 2) face(far, u, 2.88, 3.16, wood, 0.6);
        if (!here && incoming || here && !incoming) {
          const z = here?.z ?? incoming.z;
          face(far, u, z, z + 0.31, wood, 0.86, "rail");
        }
        if (incoming && incoming.z > high) face(far, u, high, incoming.z, wood, 0.72);
        near = far;
      }
    }
    frame.c.putImageData(frame.data, 0, 0);
    return frame.canvas;
  }

  function box(c, x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function text(c, s, x, y, color, size = 10, limit = 400) {
    c.textAlign = "center";
    c.fillStyle = color;
    c.font = "bold " + size + "px monospace";
    c.fillText(s, x, y, limit);
  }
  function glow(c, x, y, radius, color) {
    const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color + "77");
    gradient.addColorStop(1, color + "00");
    c.save();
    c.globalCompositeOperation = "screen";
    box(c, x - radius, y - radius, 2 * radius, 2 * radius, gradient);
    c.restore();
  }

  // La crête et les pieds utilisent les mêmes unités pour le marqueur de
  // la salle basse et pour le palier de retour.
  function beacon(c, up) {
    const night = "#0e1221";
    for (const s of [-1, 1]) {
      box(c, s * 14 - 2, -82, 5, 82, night);
      box(c, s * 14, -77, 1, 70, cyan);
      box(c, s * 14 - 4, -7, 9, 7, "#566782");
    }
    for (let j = 0; j < 8; j++) {
      box(c, -14, -8 - j * 9, 28, 4, night);
      box(c, -13, -8 - j * 9, 27, 1, "#b38460");
    }
    box(c, -19, -82, 39, 5, night);
    box(c, -12, -66, 24, 23, night);
    text(c, up ? "▲" : "▼", 0, -49, cyan, 17);
    glow(c, 0, -55, 24, cyan);
  }

  function billboard(c, h, obj, symbol) {
    const p = h.player;
    const x = obj.x - p.x, y = obj.y - p.y;
    const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
    const d = x * cos + y * sin;
    if (d < 0.28 || d > 15) return;
    const sx = W / 2 + (y * cos - x * sin) * focal / d;
    const sy = horizon + (p.z + 0.62 - obj.z) * focal / d;
    const scale = focal / d;
    if (sx < -scale || sx > W + scale) return;
    c.save();
    c.beginPath();
    for (let j = Math.max(0, Math.floor(sx - scale * 0.6)); j <= Math.min(W - 1, sx + scale * 0.6); j++) {
      let bottom = Math.min(H - 1, Math.round(sy) - 1);
      const top = Math.max(0, Math.floor(sy - scale * 1.23));
      while (bottom > top && depth[j + bottom * W] < d - 0.06) bottom--;
      if (bottom > top && depth[j + Math.floor((top + bottom) / 2) * W] > d - 0.08) {
        c.rect(j * 1.6, top * 1.6, 1.61, (bottom - top + 1) * 1.6);
      }
    }
    c.clip();
    c.translate(sx * 1.6, sy * 1.6);
    c.scale(scale * 0.016, scale * 0.016);
    c.globalAlpha = Math.min(1, (d - 0.28) * 4, (17 - d) / 7);
    symbol(c);
    c.restore();
  }

  function pedestal(c, h, n) {
    const on = active(h, n), edge = on ? green : tint[h.color];
    const night = "#121224";
    box(c, -23, -10, 46, 10, night);
    box(c, -19, -9, 38, 4, "#92664e");
    box(c, -15, -45, 30, 36, night);
    box(c, -12, -43, 24, 31, h.color >= 5 ? "#25304b" : "#5a3d39");
    for (const j of [-7, 0, 7]) box(c, j, -42, 2, 30, edge);
    for (const j of [-38, -17]) {
      box(c, -14, j, 28, 4, night);
      box(c, -12, j + 1, 24, 1, "#907561");
    }
    box(c, -22, -47, 44, 8, night);
    box(c, -24, -45, 48, 3, edge);
    box(c, -18, -83, 36, 36, night);
    for (const s of [-1, 1]) box(c, s * 16, -80, 2, 31, edge);
    box(c, -22, -84, 44, 4, edge);
    if (h.color < 5) {
      for (let i = 0; i < 4; i++) {
        box(c, -26 + i * 5, -86 - i * 2, 52 - i * 10, 2, i % 2 ? "#704243" : "#221929");
      }
      box(c, -5, -93, 10, 2, edge);
      for (const x of [-23, 21]) {
        box(c, x, -84, 2, 13, "#a45c41");
        box(c, x - 1, -75, 4, 4, gold);
      }
    } else for (const x of [-21, 19]) {
      for (let j = 0; j < 5; j++) box(c, x, -76 + j * 6, 2, 4, edge);
    }
    const label = [["☀", "☽", "★"][n], weights[n], ["↑", "→", "↓", "←"][h.pointers[n]], dots(signals[n])][h.kind];
    text(c, String(label), 0, -58, on ? green : "#ffeab4", h.kind === 3 ? 12 : 22);
    glow(c, 0, -64, 34, edge);
    if (on) text(c, "✓", 0, -97, green, 14);
  }

  function chest(c, h) {
    box(c, -32, -31, 64, 31, "#180d1c");
    box(c, -29, -28, 58, 24, h.color >= 5 ? "#293553" : "#794433");
    for (let y = -25; y < -4; y += 6) {
      box(c, -29, y, 58, 1, "#381e2b");
      box(c, -28, y + 1, 56, 1, "#e88a5259");
    }
    for (const x of [-25, 20]) {
      box(c, x - 2, -30, 9, 28, "#2a1823");
      box(c, x, -30, 5, 28, "#96552d");
      box(c, x + 1, -30, 2, 28, gold);
      for (const y of [-27, -8]) box(c, x + 1, y, 2, 2, "#f7e3bb");
    }
    const top = h.found ? -43 : -34;
    box(c, -33, top, 66, -28 - top, "#301727");
    box(c, -34, top, 68, 2, "#da935c");
    box(c, -32, top + 3, 64, 1, gold);
    for (const x of [-31, 24]) box(c, x, -5, 7, 5, "#28181d");
    if (!h.found) {
      box(c, -7, -28, 14, 14, "#231828");
      box(c, -5, -26, 10, 9, gold);
      box(c, -1, -24, 2, 5, "#28181d");
      glow(c, 0, -40, 35, gold);
      text(c, "◆", 0, -50, gold, 14);
    }
  }

  function draw(h, c, texture, prop) {
    c.save();
    const world = geometry(h, texture);
    c.imageSmoothingEnabled = false;
    c.drawImage(world, 0, 0, 640, 360);
    const items = [[h.origin, c => beacon(c, false)], [h.chest, c => chest(c, h)]];
    h.nodes.forEach(node => items.push([node, c => pedestal(c, h, node.n)]));
    const set = [
      ["moss-stone-lantern", "mushroom-stump"], ["jizo-moss", "bambous-coupes"],
      ["straw-bales", "wicker-baskets"], ["sake-casks", "brasero-fer"],
      ["armure-vide", "ratelier-vide"], ["traffic-cones", "emergency-generator"],
      ["cyber-shrine-lantern", "battery-bank"],
    ][h.color];
    for (const [x, y] of [[2, 5], [2, 9], [4, 6], [8, 8], [12, 6], [16, 5], [16, 9]]) {
      const cell = h.cells[y][x];
      if (!cell) continue;
      items.push([{ x: x + 0.5, y: y + 0.5, z: cell.z }, () => prop(set[(x + h.seed + (y > 7 ? 1 : 0)) % 2], 0, 0, 55, 78)]);
    }
    items.sort((a, b) => dist(h.player, b[0]) - dist(h.player, a[0]));
    for (const [object, symbol] of items) billboard(c, h, object, symbol);
    c.restore();
  }

  function overlay(h, c, prompt) {
    c.save();
    c.translate(12, 51);
    box(c, -3, -3, width * 5 + 6, height * 5 + 20, "#080813e8");
    for (const row of h.cells) for (const d of row) if (d) {
      box(c, d.x * 5, d.y * 5, 5, 5, d.x === gate && !h.solved ? "#bc463a"
        : d.z > 1.1 ? "#566480" : d.z > 0.5 ? "#485064" : "#333749");
    }
    for (const point of [h.origin, ...h.nodes, h.chest]) {
      box(c, point.x * 5 - 2.5, point.y * 5 - 2.5, 5, 5,
        point === h.origin ? cyan : point === h.chest ? gold : active(h, point.n) ? green : "#fd72c0");
    }
    text(c, "+" + h.player.z.toFixed(2) + " m", 47, 86, cyan, 10, 92);
    c.translate(h.player.x * 5, h.player.y * 5);
    c.rotate(h.player.angle);
    c.fillStyle = "#fff4d5";
    c.beginPath();
    c.moveTo(6, 0); c.lineTo(-3, -3); c.lineTo(-3, 3); c.fill();
    c.restore();
    c.save();
    const a = at(h);
    const label = prompt(h.timer ? h.message : a ? "E · " + a.label : objective(h));
    const size = clamp(label.length * 7 + 22, 130, 410);
    box(c, 320 - size / 2, 268, size, 22, "#0b0914ed");
    text(c, label, 320, 283, a ? cyan : "#fff3c9", 11, size - 8);
    c.restore();
  }
  window.KageHeights = { landing, build, walk, interact, objective, at, journal, draw, overlay, beacon };
})();
