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

  // Chaque voie part de (3,7) et finit en (15,7). Indiquer successivement
  // la profondeur du palier et l'abscisse du prochain virage, en cases.
  // Pieux, Hache, Feu, Laser et Bois vermoulu, d'ouest en est sur chaque voie.
  const PASSAGES = {
    "contaminated-sanctuary": ["Les cordes de deuil", "Nœud de lin", "HPBF", [3, 8, 1], [10, 4, 12, 10, 9]],
    "kurokawa-donjon": ["La galerie des archers", "Plume de héron", "PHBP", [5, 4, 2, 10, 5], [12, 8, 10]],
    "kurokawa-sick-house": ["Les bains de soufre", "Ampoule d’ambre", "FBFP", [2, 8, 5], [9, 4, 13, 14, 11]],
    "market-road-shrine": ["Le passage des porteurs", "Jeton de pèlerin", "BHFP", [4, 10, 1], [10, 4, 12, 8, 9, 14, 13]],
    "daimyo-archive": ["Les rayons interdits", "Sceau d’encre", "HFHP", [1, 4, 4, 8, 2], [12, 10, 9]],
    "forest-root-heart": ["Les racines creuses", "Écorce gravée", "BPBH", [5, 8, 2, 14, 5], [10, 4, 13, 10, 11]],
    "bamboo-moon-sanctum": ["Les roseaux tranchants", "Éclat de nacre", "PHHB", [3, 4, 1, 10, 4], [11, 8, 9, 14, 13]],
    "fields-granary-cellar": ["La meule sous le silo", "Dent de meule", "HBBP", [1, 8, 4, 14, 2], [12, 4, 10, 10, 13]],
    "city-firewatch-vault": ["Les fourneaux", "Tison de veille", "FFBH", [4, 8, 2, 14, 5], [13, 8, 10]],
    "castle-yomi-threshold": ["Les oubliettes du roi", "Anneau du geôlier", "HPPF", [2, 10, 5, 14, 3], [9, 4, 12, 8, 10]],
    "modern-lab-containment": ["Le sas de sécurité", "Badge scellé", "LFFL", [4, 8, 1, 14, 3], [13, 10, 9]],
    "cyber-yomi-mainframe": ["La mémoire fantôme", "Clé de silicium", "LLPL", [1, 4, 5, 10, 2], [10, 8, 12]],
    "rescue-watchfire": ["Le flanc du brasier", "Briquet de silex", "FHPB", [2, 4, 5, 8, 3], [12, 8, 10, 14, 12]],
    "rescue-wind": ["L’escalier du vent", "Pale de cyprès", "BPHB", [3, 10, 1, 14, 5], [13, 4, 9, 10, 12]],
    "rescue-mill": ["Le bief asséché", "Verrou d’écluse", "PBHP", [5, 4, 3, 8, 1], [9, 8, 13, 14, 11]],
    "rescue-platform": ["Les rails de service", "Plaque de quai", "PLLF", [2, 8, 4], [10, 4, 13, 8, 9, 14, 12]],
    "rescue-relay": ["La boucle de secours", "Puce de routage", "LFPL", [1, 10, 4, 14, 2], [11, 4, 9, 8, 12]],
  };
  const secretKey = id => "height-route:" + id;
  const violet = "#cf9aff";
  const traps = {
    H: { name: "Hache", live: 0.9 },
    F: { name: "Brûleur", live: 1.6 },
    L: { name: "Laser", live: 1.2 },
    B: { name: "Plancher", pressure: true, live: 2 },
    P: { name: "Pieux", pressure: true, live: 1.1 },
  };
  const cadence = {
    story:    { warn: 1.65, rest: 3.6 },
    standard: { warn: 1.18, rest: 2.45 },
    veteran:  { warn: 0.86, rest: 1.65 },
  };
  // Seul le couloir occidental rejoint la pièce annexe. Les balcons sud
  // de la galerie initiale descendent eux aussi jusqu'à la ligne 13.
  const inPassage = h => h.route.open && (h.player.y >= 14 || h.player.x < 2 && h.player.y >= 10);
  const passageGate = (h, x, y) => y < 14 && x === gate && !h.solved;
  const point = d => ({ x: d.x + 0.5, y: d.y + 0.5, z: d.z });

  // La travée du sud est physiquement raccordée au palier par son escalier.
  // Les anciennes cartes gardent leurs dimensions jusqu'au premier passage.
  function extend(h) {
    const r = h.route;
    const [, , types, north, south] = PASSAGES[h.id];
    const add = (x, y, z) => h.cells[y][x] = { x, y, z };
    const middle = 0.72;
    if (!r.open) {
      r.open = true;
      for (let y = height; y < 29; y++) h.cells.push(Array(width).fill(null));
      for (let y = 10; y <= 21; y++) add(1, y, Math.min(middle, (y - 9) * 0.12));
      for (let x = 2; x <= 3; x++) add(x, 21, middle);
      for (let x = 15; x <= 17; x++) for (let y = 20; y <= 22; y++) add(x, y, middle);
      r.fork = point(h.cells[21][3]);
      r.relic = point(h.cells[21][16]);
      r.traps = [];
      r.lanes = [north, south].map((turns, i) => {
        const path = [];
        let x = 3, y = 7;
        for (const [j, end] of [...turns, 15, 7].entries()) {
          while ((j % 2 ? x : y) !== end) {
            if (j % 2) x += Math.sign(end - x);
            else y += Math.sign(end - y);
            const slope = (i ? -1 : 1) * Math.min(1, Math.abs(y - 7) / 3);
            path.push(add(x, y + 14, middle + slope * (0.42 + (h.seed % 3) * 0.06)));
          }
        }
        for (const x of [6, 12]) {
          const d = path.find(cell => cell.x === x);
          const type = types[r.traps.length];
          const trap = { ...point(d), type, stage: "idle", left: 0, progress: 0, radius: 0.5 };
          d.trap = trap;
          if (type === "F") {
            const dir = x === 6 ? 1 : -1;
            trap.radius = 1;
            trap.x += dir * 0.5;
            h.cells[d.y][x + dir].trap = trap;
          }
          r.traps.push(trap);
        }
        return path;
      });
      const stand = r.lanes[1].find(cell => cell.x === 9);
      r.winch = point(stand);
      r.checkpoint = r.fork;
    }
    // Le treuil du bas déploie un demi-pont. L'autre moitié s'abaisse
    // quand on a pris la relique, permettant les futurs allers-retours.
    if (r.latched) {
      const row = Math.floor(r.winch.y);
      for (let y = 22; y < row; y++) add(9, y, middle + (r.winch.z - middle) * (y - 21) / (row - 21));
      for (let x = r.found ? 4 : 9; x < 15; x++) add(x, 21, middle);
    }
    h.map = acousticMap(h);
  }

  function recordRoute(h, state) {
    const r = h.route;
    const p = window.KageSave.load();
    const id = secretKey(h.id);
    if (p.decisions[id] === "found") state = "found";
    else if (state === "found") {
      if (p.currencies.yomiAsh >= window.KageSave.currencyLimits.yomiAsh) return false;
      p.currencies.yomiAsh++;
    }
    p.decisions[id] = state;
    window.KageSave.save(p);
    r.found = state === "found";
    r.latched = r.found || state === "bridge";
    extend(h);
    return true;
  }

  function useRoute(h, action, play) {
    const r = h.route;
    h.timer = 2.6;
    if (action === "open") {
      recordRoute(h, "open");
      h.message = "Passage ouvert · Suis le fil violet au sud";
      play("playObjectiveCue", "passage");
    } else if (action === "bridge") {
      recordRoute(h, "bridge");
      h.message = "Pont abaissé · Rejoins le centre vers le nord";
      play("playObjectiveCue", "escape-trap");
    } else if (action === "return") {
      Object.assign(h.player, r.door, { angle: -Math.PI / 2 });
      r.focus = null;
      h.message = "Retour à la galerie · " + h.title;
      play("playObjectiveCue", "passage");
    } else if (recordRoute(h, "found")) {
      r.focus = null;
      h.message = r.token + " · +1 cendre du Yomi";
      play("playObjectiveCue", "escape-trap");
      play("playPickup");
    } else h.message = "Réserve pleine · Reviens chercher la cendre";
  }

  function stage(t, name, seconds) {
    t.stage = name;
    t.left = seconds;
    t.duration = seconds;
    t.progress = 0;
  }

  function updatePassage(h, dt, still, play, difficulty, moving) {
    const r = h.route, p = h.player;
    r.still = still;
    r.focus = null;
    if (r.found || p.y < 14) return;
    const timing = cadence[difficulty] || cadence.standard;
    // Le ralenti allonge le préavis sans jamais arrêter un cycle dangereux.
    const extra = still ? 0.45 : 0;
    for (const t of r.traps) {
      const d = dist(p, t);
      if (d > 3.45) {
        stage(t, "idle", 0);
        continue;
      }
      const spec = traps[t.type];
      const underfoot = Math.abs(p.x - t.x) < t.radius && Math.abs(p.y - t.y) < 0.5;
      if (!r.focus || d < dist(p, r.focus)) r.focus = t;
      if (t.stage !== "idle") {
        t.left = Math.max(0, t.left - dt);
        t.progress = still ? 0 : 1 - t.left / t.duration;
      }
      if (!t.left) {
        if (t.stage === "warning") stage(t, "live", spec.live);
        else if (t.stage === "live") stage(t, "rest", timing.rest + extra);
        else if (spec.pressure && !underfoot) stage(t, "idle", 0);
        else {
          stage(t, "warning", timing.warn + extra);
          play("playObjectiveCue", "warning-trap");
        }
      }
      if (underfoot && t.stage === "live" && (t.type !== "L" || moving)) {
        // Un échec ne retire ni vie ni butin à la mission de combat.
        const toNorth = r.checkpoint === r.winch || t.y < 21;
        Object.assign(p, r.checkpoint, { angle: (toNorth ? -1 : 1) * Math.PI / 2 });
        r.lock = 0.35;
        r.failures++;
        h.timer = 1.9;
        h.message = spec.name + " · Rappel au fanion bleu";
        r.focus = null;
        for (const trap of r.traps) stage(trap, "idle", 0);
        play("playObjectiveCue", "warning-trap");
        return;
      }
    }
    if (dist(p, r.fork) < 0.7) r.checkpoint = r.fork;
    if (r.latched && dist(p, r.winch) < 0.7) r.checkpoint = r.winch;
  }

  function journal(decisions) {
    return Object.entries(HALLS).map(([id, [title, token]]) => ({
      title, token, state: decisions[key(id)] || "",
      passage: PASSAGES[id][0], relic: PASSAGES[id][1], route: decisions[secretKey(id)] || "",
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
      const outer = x === 0 || y === 0 || x === width - 1 || y === h.cells.length - 1;
      const column = !d && (x % 4 === 2 && (y === 4 || y === 10)
        || x === gate && Math.abs(y - 7) === 1
        || y === 14 || x === 1 && y === 10
        || y > 14 && x % 4 === 1 && y % 4 === 1);
      return outer || column || passageGate(h, x, y) ? "1" : "0";
    }));
  }

  function build(m) {
    const [title, token, color, kind, ...arms] = HALLS[m.id];
    const seed = Object.keys(HALLS).indexOf(m.id);
    const decisions = window.KageSave.load().decisions;
    const state = decisions[key(m.id)];
    const route = decisions[secretKey(m.id)];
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
      route: { door: point(cells[9][1]), name: PASSAGES[m.id][0], token: PASSAGES[m.id][1],
        open: false, found: route === "found", latched: route === "bridge" || route === "found",
        lock: 0, failures: 0 },
    };
    if (route) extend(h);
    else h.map = acousticMap(h);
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
    const r = h.route;
    if (!r.open && dist(p, r.door) < 1.15) return { route: "open", label: "Soulever le sceau violet" };
    if (r.open && dist(p, r.winch) < 1 && !r.latched) return { route: "bridge", label: "Abaisser le pont central" };
    if (r.open && dist(p, r.relic) < 1.1) return r.found
      ? { route: "return", label: "Retour à la galerie" }
      : { route: "relic", label: "Prendre la relique" };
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
    if (inPassage(h)) {
      if (h.route.found) return "Pont sécurisé · V pour redescendre";
      if (h.route.latched) return "Pont central ouvert · Rejoins le losange doré";
      if (h.player.x < 2.1) return "Tourne à gauche au bout de la passerelle";
      return "Nord · épreuves   /   Sud · treuil du pont";
    }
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
    if (action?.route) return useRoute(h, action.route, play);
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

  function walk(h, dt, forward, strafe, turn, sprint, still, play, difficulty) {
    if (!still) h.time += dt;
    h.timer = Math.max(0, h.timer - dt);
    const p = h.player;
    p.angle += turn * dt * 1.9;
    h.route.lock = Math.max(0, h.route.lock - dt);
    const speed = h.route.lock ? 0 : (sprint ? 3.2 : 2.25) * dt / Math.max(1, Math.hypot(forward, strafe));
    const dx = (Math.cos(p.angle) * forward - Math.sin(p.angle) * strafe) * speed;
    const dy = (Math.sin(p.angle) * forward + Math.cos(p.angle) * strafe) * speed;
    const cell = (x, y) => h.cells[Math.floor(y)][Math.floor(x)];
    const allowed = (x, y) => {
      const here = cell(p.x, p.y);
      for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) {
        const d = cell(x + a, y + b);
        if (!d || h.map[d.y][d.x] === "1" || Math.abs(d.z - here.z) > 0.21) return false;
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
    if (h.route.open) updatePassage(h, dt, still, play, difficulty, x !== p.x || y !== p.y);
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
    function paint(y, d, texture, u, v, light, glow = 0, signal) {
      const pixel = col + y * W;
      if (d >= depth[pixel] || d < 0.025) return;
      depth[pixel] = d;
      const slot = pixel * 4;
      const tx = ((Math.floor(v * 128) & 127) * 128 + (Math.floor(u * 128) & 127)) * 4;
      const haze = Math.min(1, d * 0.054);
      const shade = light * (1 - 0.8 * haze);
      const fog = haze * 0.09 + glow * (1 - 0.68 * haze);
      pixels[slot] = (texture ? texture[tx] : 42) * shade + (signal ? signal >> 16 : red) * fog + 5;
      pixels[slot + 1] = (texture ? texture[tx + 1] : 36) * shade + (signal ? signal >> 8 & 255 : green) * fog + 6;
      pixels[slot + 2] = (texture ? texture[tx + 2] : 48) * shade + (signal ? signal & 255 : blue) * fog + 15;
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
      for (let n = 0; n < width + h.cells.length; n++) {
        const here = h.cells[y]?.[x];
        const trap = !h.route.found && here?.trap;
        const fallen = trap?.type === "B" && trap.stage === "live";
        const high = fallen ? -1.6 : here?.z ?? -1.6;
        const far = Math.min(tx, ty);
        const dist = (eye - high) * focal;
        if (dist > 0) {
          const a = Math.max(horizon + 1, Math.ceil(horizon + dist / far));
          const b = Math.min(H, Math.ceil(horizon + dist / near));
          for (let j = a; j < b; j++) {
            const d = dist / (j - horizon);
            const u = player.x + dx * d, v = player.y + dy * d;
            const rim = u % 1 < 0.024 || v % 1 < 0.024;
            if (trap) {
              const u0 = Math.abs(u % 1 - 0.5), v0 = Math.abs(v % 1 - 0.5);
              const band = Math.max(u0, v0) > 0.4;
              const stripe = band && (u + v) * 7 % 1 < 0.52;
              const ring = Math.abs(u0 + v0 - 0.32) < 0.024;
              const ink = trap.stage === "live" ? 0xff293a : trap.stage === "rest" ? 0x66ffb4 : 0xffb238;
              const grain = trap.type === "B" && (u * 6 % 1 < 0.06 || v0 < 0.05 && u0 < 0.3);
              paint(j, d, trap.type === "B" ? wood : panel, u, v, fallen ? 0.11 : band || grain ? 0.22 : 0.62,
                fallen ? 0.18 : stripe || ring ? 1.06 : 0.1, ink);
            } else if (here && (y > 13 || x === 1 && y >= 9)) {
              const shaft = x === 1;
              const bridge = y === 21 && x >= 4 && x < 15;
              const stripe = shaft ? Math.abs(u - 1.5) < 0.035 : bridge
                ? Math.abs(v - 21.5) < 0.04 : rim && (u + v) * 4 % 1 < 0.58;
              paint(j, d, bridge ? wood : ground, u, v, rim ? 0.62 : 1.05, stripe ? 0.75 : 0,
                shaft ? 0xbd66ff : bridge ? 0xffbf55 : 0x82bbcb);
            } else if (here) {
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
          const locked = passageGate(h, x, y);
          const column = x > 0 && y > 0 && x < width - 1 && y < h.cells.length - 1;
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

  const dark = "#110e21", steel = "#9cabbc", hot = "#ff535b";
  const signalColor = t => t.stage === "rest" ? green : t.stage === "live" ? hot : gold;

  function framePosts(c, color, neon) {
    for (const x of [-45, 37]) {
      box(c, x - 2, -110, 12, 110, dark);
      box(c, x, -108, 8, 104, neon ? "#405068" : "#7d3726");
      box(c, x, -108, 2, 102, neon ? "#708db0" : "#cc703e");
      box(c, x - 4, -14, 16, 14, dark);
      for (const y of [-98, -82, -18, -10]) box(c, x - 2, y, 12, 2, color);
    }
    box(c, -54, -111, 108, 10, dark);
    box(c, -52, -108, 104, 3, color);
    if (!neon) {
      box(c, -53, -96, 106, 6, "#47202b");
      for (const x of [-53, 47]) box(c, x, -116, 6, 8, dark);
      box(c, -33, -114, 66, 4, dark);
    }
  }

  function seal(c, color, raised, neon) {
    framePosts(c, color, neon);
    if (raised) return;
    for (let x = -36; x < 36; x += 8) {
      box(c, x, -92, 7, 92, "#281f36");
      box(c, x, -90, 2, 88, "#463147");
    }
    box(c, -37, -71, 74, 3, color);
    box(c, -37, -33, 74, 3, color);
    c.save();
    c.translate(0, -51);
    c.rotate(Math.PI / 4);
    box(c, -20, -20, 40, 40, color);
    box(c, -18, -18, 36, 36, dark);
    box(c, -10, -10, 20, 20, color);
    box(c, -5, -5, 10, 10, dark);
    c.restore();
    glow(c, 0, -51, 49, color);
  }

  function fanion(c, r, lever) {
    const color = lever && !r.latched ? violet : cyan;
    box(c, -9, -6, 18, 6, dark);
    box(c, -4, -103, 8, 98, dark);
    box(c, -2, -101, 2, 96, "#b47d4d");
    box(c, -18, -94, 36, 46, dark);
    box(c, -15, -92, 30, 41, color);
    box(c, -12, -89, 24, 35, "#20243e");
    box(c, -20, -97, 40, 4, "#bb9956");
    text(c, lever ? r.latched ? "✓" : "↕" : "⚑", 0, -65, color, 19);
    if (lever) {
      box(c, -27, -32, 54, 29, "#211726");
      box(c, -23, -29, 46, 22, "#804936");
      for (let x = -16; x < 18; x += 6) box(c, x, -28, 4, 20, "#b3885b");
      for (const x of [-26, 19]) box(c, x, -36, 7, 30, dark);
      const y = r.latched ? -20 : -46;
      box(c, 24, y, 5, 29, "#d4ab71");
      box(c, 22, y, 12, 5, color);
    }
    glow(c, 0, -70, 38, color);
  }

  function drawTrap(c, t, r) {
    const live = t.stage === "live", color = signalColor(t);
    const progress = r.still ? 0.5 : t.progress;
    const neon = t.type === "L";
    if (t.type === "H" || neon) framePosts(c, color, neon);
    else {
      for (const x of [-44, 37]) {
        box(c, x - 2, -40, 11, 40, dark);
        box(c, x, -38, 7, 33, "#635273");
        box(c, x - 1, -35, 9, 8, color);
        box(c, x - 3, -7, 13, 7, dark);
      }
    }
    if (t.type === "H") {
      c.save();
      c.translate(0, -102);
      const swing = live ? (0.5 - progress) * 0.92 : t.stage === "warning" ? 0.45 : -0.45;
      c.rotate(r.still ? live ? 0 : -0.39 : swing);
      box(c, -4, 0, 8, 54, dark);
      box(c, -2, 0, 3, 54, "#a48451");
      for (let j = 0; j < 17; j++) {
        const d = 7 + j;
        const y = 41 + j * 2;
        box(c, -d - 2, y, 2 * d + 4, 4, dark);
        box(c, -d, y, d, 2, "#45577a");
        box(c, 0, y, d, 2, steel);
        box(c, -d, y, 2, 2, "#d4efff");
      }
      for (let j = -24; j < 24; j++) {
        const y = 75 - Math.round(j * j * 0.011);
        box(c, j, y - 3, 1, 6, "#eefbff");
        box(c, j, y + 3, 1, 2, color);
      }
      box(c, -3, 48, 6, 6, dark);
      c.restore();
    } else if (t.type === "L") {
      for (let j = 0; j < 5; j++) {
        const y = -12 - j * 17;
        for (const x of [-40, 34]) {
          box(c, x - 2, y - 4, 10, 10, dark);
          box(c, x, y - 2, 6, 5, color);
        }
        if (live) {
          box(c, -34, y - 2, 68, 5, "#ff152dc2");
          box(c, -34, y, 68, 1, "#ffffdc");
        } else if (t.stage === "warning") {
          for (let x = -34; x <= 32; x += 7) box(c, x, y, 4, 1, gold);
        }
      }
    } else if (t.type === "P") {
      for (let x = -30; x <= 30; x += 15) {
        const a = live ? 13 : 3;
        for (let i = 0; i < a; i++) {
          const w = Math.ceil(6 * (a - i) / a);
          box(c, x - w, -5 - i * 5, w, 5, steel);
          box(c, x, -5 - i * 5, w, 5, "#506688");
          box(c, x - w, -5 - i * 5, 1, 5, live ? hot : "#cfe0eb");
        }
      }
    } else if (t.type === "F") {
      box(c, -38, -7, 76, 7, dark);
      for (let j = 0; j < 9; j++) {
        const x = j * 8 - 32;
        const wind = Math.sin(j * 3.8 + progress * 16);
        const size = live ? 16 + Math.floor(5 * wind) : t.stage === "warning" ? 2 : 0;
        for (let k = 0; k < size; k++) {
          const dx = Math.round(k * wind / 2);
          box(c, x + dx - 5, -10 - 4 * k, 10, 4, "#e93224");
          if (k < size * 0.78) box(c, x + dx - 4, -10 - 4 * k, 8, 4, "#ff942e");
          if (k < size * 0.4) box(c, x + dx - 3, -10 - 4 * k, 6, 4, "#fff397");
        }
      }
    } else {
      for (const x of [-44, 29]) {
        box(c, x, -53, 16, 16, dark);
        text(c, "↓", x + 8, -40, color, 14);
      }
    }
    if (live || t.stage === "warning") glow(c, 0, -35, 56, color);
  }

  function warning(t) {
    const spec = traps[t.type];
    const left = (Math.ceil(t.left * 10) / 10).toFixed(1).replace(".", ",") + " s";
    if (t.stage === "idle") return spec.name + " · Traverse sans t’arrêter";
    if (t.stage === "warning") return spec.name + " · " + (spec.pressure ? "Quitte la dalle · " : "Danger dans ") + left;
    if (t.stage === "rest") return "Voie libre · " + left;
    return (t.type === "L" ? "Laser · Reste immobile" : spec.name + " · Attends") + " · " + left;
  }

  function draw(h, c, texture, prop) {
    c.save();
    const world = geometry(h, texture);
    c.imageSmoothingEnabled = false;
    c.drawImage(world, 0, 0, 640, 360);
    const items = [[h.origin, c => beacon(c, false)], [h.chest, c => chest(c, h)]];
    const r = h.route;
    items.push([{ ...r.door, y: 9.88 }, c => seal(c, violet, r.open, h.color >= 5)]);
    if (r.open && h.player.y > 8) {
      items.push([r.fork, c => fanion(c, r, false)], [r.winch, c => fanion(c, r, true)],
        [r.relic, c => chest(c, { found: r.found, color: h.color })]);
      if (!r.found) for (const t of r.traps) items.push([t, c => drawTrap(c, t, r)]);
    }
    h.nodes.forEach(node => items.push([node, c => pedestal(c, h, node.n)]));
    const set = [
      ["moss-stone-lantern", "mushroom-stump"], ["jizo-moss", "bambous-coupes"],
      ["straw-bales", "wicker-baskets"], ["sake-casks", "brasero-fer"],
      ["armure-vide", "ratelier-vide"], ["traffic-cones", "emergency-generator"],
      ["cyber-shrine-lantern", "battery-bank"],
    ][h.color];
    if (r.open && h.player.y > 14) {
      for (let j = 0; j < 2; j++) {
        items.push([point(h.cells[20 + j * 2][17]), () => prop(set[j], 0, 0, 68, 87)]);
      }
    }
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
    const r = h.route;
    const first = !inPassage(h) ? 0 : h.player.y >= 15 ? 14 : Math.floor(h.player.y) - 7;
    c.save();
    c.translate(12, 51);
    box(c, -3, -3, width * 5 + 6, height * 5 + 33, "#080813e8");
    text(c, "+" + h.player.z.toFixed(2) + " m", 47, 86, cyan, 10, 92);
    text(c, inPassage(h) ? r.found ? "Pont sécurisé" : r.latched ? "Pont déployé" : "◆ Treuil au sud"
      : r.open ? "◆ Passage sud" : "◆ Sceau au sud", 47, 99, violet, 9, 92);
    c.beginPath();
    c.rect(0, 0, width * 5, height * 5);
    c.clip();
    c.translate(0, -first * 5);
    for (const row of h.cells) for (const d of row) if (d) {
      box(c, d.x * 5, d.y * 5, 5, 5, passageGate(h, d.x, d.y) ? "#bc463a"
        : d.trap && !r.found ? signalColor(d.trap) : d.y === 21 && d.x > 3 && d.x < 15 ? "#7dad8c"
        : d.z > 1.1 ? "#566480" : d.z > 0.5 ? "#485064" : "#333749");
    }
    for (const point of [h.origin, ...h.nodes, h.chest]) {
      box(c, point.x * 5 - 2.5, point.y * 5 - 2.5, 5, 5,
        point === h.origin ? cyan : point === h.chest ? gold : active(h, point.n) ? green : "#fd72c0");
    }
    const mark = (p, color) => box(c, p.x * 5 - 2.5, p.y * 5 - 2.5, 5, 5, color);
    mark(r.door, violet);
    if (r.open) {
      mark(r.relic, r.found ? green : gold);
      mark(r.fork, cyan);
      mark(r.winch, r.latched ? cyan : violet);
    }
    c.translate(h.player.x * 5, h.player.y * 5);
    c.rotate(h.player.angle);
    c.fillStyle = "#fff4d5";
    c.beginPath();
    c.moveTo(6, 0); c.lineTo(-3, -3); c.lineTo(-3, 3); c.fill();
    c.restore();
    c.save();
    const a = at(h);
    const t = !a && r.focus;
    const label = prompt(t ? warning(t) : h.timer ? h.message : a ? "E · " + a.label : objective(h));
    const size = clamp(label.length * 7 + 22, 130, 410);
    box(c, 320 - size / 2, 268, size, 22, "#0b0914ed");
    text(c, label, 320, 283, t ? signalColor(t) : a ? cyan : "#fff3c9", 11, size - 8);
    if (t && t.stage !== "idle") {
      box(c, 320 - size / 2, 290, size, 3, "#200f18");
      box(c, 320 - size / 2, 290, size * (1 - t.progress), 3, signalColor(t));
    }
    c.restore();
  }
  window.KageHeights = { landing, build, walk, interact, objective, at, journal, draw, overlay, beacon, inPassage };
})();
