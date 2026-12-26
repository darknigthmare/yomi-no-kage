(() => {
  "use strict";

  // Chaque poste a une emprise de 64 px sur une dalle continue. Les postes
  // restent à distance des seuils, du relais, des voyageurs et des objets.
  const posts = {
    "kai-forest-pass": [295, "Nao", "Je peux enfin faire sécher les feuilles du torrent."],
    "forest-abandoned-camp": [914, "Gen", "Les bûcherons auront une tisane chaude à leur retour."],
    "forest-root-sanctuary": [900, "Sōta", "Je reconnais l’odeur du baume de ma sœur."],
    "shigure-bamboo-grove": [1994, "Ichi", "Ce souffle dans les roseaux… ma fille reconnaîtra le signal."],
    "bamboo-hollow-path": [890, "Kaede", "Les éclaireurs de l’est viennent de répondre."],
    "bamboo-moon-clearing": [2289, "Kiyo", "Les porteurs ont retrouvé la piste de mes ballots."],
    "tsuru-rice-fields": [307, "Chika", "Les pousses ont déjà les pieds dans l’eau."],
    "fields-drowned-paddies": [1004, "Jirō", "La crue se retire enfin derrière la digue."],
    "fields-mill-road": [2562, "Yori", "La farine tombera dans les sacs avant la relève."],
    "fields-burning-granary": [1074, "Tae", "Le courant éloigne les cendres de notre réserve."],
    "kurokawa-main-street": [724, "Fumi", "Le temple peut rouvrir ses cuisines."],
    "kurokawa-back-street": [1926, "Rin", "Remplissons les jarres avant la prochaine averse."],
    "kurokawa-market-east": [1515, "Tora", "Je vois les porteurs d’eau descendre vers le marché."],
    "city-castle-approach": [1026, "Ken", "Les sentinelles n’auront plus à quitter les remparts."],
    "castle-lower-court": [1702, "Hiko", "Le messager vient de franchir la porte de la cour."],
    "castle-residence": [366, "Ume", "Les noms des familles ont rejoint le registre."],
    "castle-armory": [848, "Hana", "La relève est consignée. Les recrues peuvent rentrer."],
    "castle-donjon": [142, "Jin", "Le double des ordres est à l’abri dans le donjon."],
    "castle-yomi-rift": [210, "Gorō", "La dernière page n’a pas traversé la faille."],
    "tokyo-contemporary-rift": [905, "Maki", "J’entends la radio du convoi à travers le mur."],
    "modern-subway-station": [296, "Saki", "Le panneau d’évacuation s’allume de nouveau."],
    "modern-quarantine-hospital": [1740, "Aoi", "La chambre froide est repartie. On a sauvé les poches."],
    "modern-metropolitan-lab": [1035, "Kiri", "Les analyses défilent sur l’écran du laboratoire."],
    "neo-edo-cyber-rift": [876, "Nagi", "Les prières de nos familles remontent sur le réseau."],
    "cyber-neon-market": [1014, "Aya", "Les étals peuvent recevoir les commandes du quartier."],
    "cyber-maglev-ruins": [1850, "Toki", "Je viens de retrouver le plan des aiguillages."],
    "cyber-yomi-datacenter": [2380, "Sen", "La copie de secours a franchi le dernier relais."],
    "cyber-shogun-core": [2600, "K-07", "Signal reçu. Les moniteurs locaux passent en mode autonome."],
  };

  const work = [
    null,
    ["Séchoir à simples", "Raviver les braises", "Régler le tirage", "Les voyageurs sentiront la fumée du refuge."],
    ["Carillon de veille", "Tendre la corde", "Accorder les tubes", "Les trois notes ont réveillé les veilleurs du col."],
    ["Roue d’irrigation", "Libérer la roue", "Fermer la vanne", "La digue tiendra jusqu’aux premières lueurs."],
    ["Puits de pluie", "Remonter le seau", "Bloquer le treuil", "Le couvercle est fermé. Personne ne souillera la réserve."],
    ["Presse du clan", "Apposer le sceau", "Marquer la relève", "Le laissez-passer est prêt pour la ronde de minuit."],
    ["Groupe de secours", "Amorcer la pompe", "Basculer sur batterie", "La veilleuse restera allumée jusqu’au matin."],
    ["Drone des archives", "Aligner les antennes", "Caler la fréquence", "La purge nocturne ne touchera plus nos données."],
  ];
  const color = "#82f6c6";
  const phaseAt = t => window.KageAtmosphere?.daylight?.(t)?.phase || "day";
  const key = e => "street:" + e.id + ":" + e.shift;
  const night = phase => phase === "dusk" || phase === "night";

  function create(area, actors, elapsed) {
    const post = posts[area?.id];
    if (!post) return;
    const [x, name, thanks] = post;
    const host = actors.find(a => a.person?.[0] === name);
    if (!host) return;
    const e = { x, name, host, thanks, id: area.id, act: area.actOrder,
      time: 0, called: false, cheer: 0, misses: 0 };
    refresh(e, phaseAt(elapsed));
    return e;
  }

  // Un service en attente de confirmation ne peut pas expirer au crépuscule.
  function refresh(e, phase) {
    const decisions = window.KageSave?.load?.()?.decisions || {};
    const prefix = "street:" + e.id + ":";
    e.phase = phase;
    e.shift = decisions[prefix + "day"] === "ready" ? "day"
      : decisions[prefix + "night"] === "ready" ? "night" : night(phase) ? "night" : "day";
    e.state = decisions[key(e)] || "idle";
    e.action = work[e.act][e.shift === "night" ? 2 : 1];
    e.called = false;
    e.misses = 0;
  }

  function tick(e, elapsed, dt, still, clear, near, cue) {
    const phase = phaseAt(elapsed);
    if (e.phase !== phase || (e.state === "done" && night(phase) !== (e.shift === "night"))) {
      // Finir le geste commencé avant que la relève ne prenne le poste.
      if (e.state !== "adjust") refresh(e, phase);
    }
    if (!still) e.time += dt;
    e.cheer = Math.max(0, e.cheer - dt);
    e.warn = Math.max(0, (e.warn || 0) - dt);
    if (e.state === "adjust") {
      if (!clear || !near) {
        e.state = "idle";
        e.misses = 0;
      } else {
        // Tirage progressif, pendule du carillon, roue continue, treuil
        // réversible, presse à came, pompe à crans, balayage du drone.
        e.progress += dt * (e.misses ? 0.62 : 1);
        const t = e.progress;
        if (still) e.needle = e.goal;
        else if (e.act === 1) e.needle = 1 - (1 - (t * 0.48 % 1)) ** 2;
        else if (e.act === 2) e.needle = (1 - Math.cos(t * 2.45)) / 2;
        else if (e.act === 3) e.needle = t * 0.62 % 1;
        else if (e.act === 4) e.needle = 1 - Math.abs(t * 0.8 % 2 - 1);
        else if (e.act === 5) e.needle = Math.sin(t * 1.34) ** 4;
        else if (e.act === 6) e.needle = Math.floor(t * 6) % 11 / 10;
        else e.needle = (1 - Math.cos(2.45 * t + 0.4 * Math.sin(t * 4))) / 2;
      }
    } else if (e.state === "idle" && near && clear && !e.called) {
      e.called = true;
      cue("playObjectiveCue", "street-call");
    }
  }

  function prompt(e) {
    if (e.state !== "adjust") return "E · " + e.action;
    if (e.warn > 0) return "Raté · Réessayer avec E";
    return Math.abs(e.needle - e.goal) <= e.tolerance ? "E · Maintenant !" : "E dans le cadre";
  }

  function help(e, still, cue, announce) {
    if (e.state === "idle") {
      e.state = "adjust";
      e.progress = 0;
      e.goal = (e.shift === "day" ? 0.27 : 0.59) + (e.act % 3) * 0.08;
      e.tolerance = 0.145;
      e.needle = still ? e.goal : 0;
      e.warn = 0;
      if (!e.called) cue("playObjectiveCue", "street-call");
      e.called = true;
    } else if (e.state === "adjust") {
      if (Math.abs(e.needle - e.goal) > e.tolerance) {
        e.warn = 0.48;
        e.misses++;
        e.tolerance = Math.min(1, e.tolerance + 0.15);
        return;
      }
      const profile = window.KageSave.load();
      if (profile.decisions[key(e)]) return refresh(e, e.phase);
      profile.decisions[key(e)] = "ready";
      window.KageSave.save(profile);
      e.state = "ready";
      e.cheer = 2.8;
      cue("playObjectiveCue", "street-thanks");
      announce(work[e.act][0] + " · Prévenir " + e.name + (e.host.x < e.x ? " ◂" : " ▸"));
    }
  }

  // La décision et les mon partent dans la même sauvegarde que le dialogue.
  function settle(e, profile, action, offers, cue) {
    const id = key(e);
    if (profile.decisions[id] !== "ready") return;
    const full = profile.currencies.mon > 9999999 - 12;
    offers.length = 0;
    const title = work[e.act][0];
    const reply = e.shift === "night" ? work[e.act][3] : e.thanks;
    offers.push(["back", "Autres sujets"]);
    if (action !== "report" || full) {
      offers.unshift(["report", full ? "Bourse pleine" : "Confirmer · +12 mon", full]);
      return { line: "Tu as réussi ? " + (e.shift === "day" ? "La rue compte sur toi." : "La garde du soir attend un signe."),
        note: title + " · " + e.action + " ✓" };
    }
    profile.currencies.mon += 12;
    profile.decisions[id] = "done";
    e.state = "done";
    e.cheer = 3.5;
    cue("playObjectiveCue", "street-thanks");
    return { line: reply, note: title + " · Service rendu · +12 mon", changed: true };
  }

  // Les objets suivent la main du passant, pas le centre de sa silhouette.
  function carry(box, hand, reach, act, phase, t) {
    const ink = "#21192d";
    const x = reach + 1, y = hand - 2;
    if (act > 5) {
      box(x - 1, y - 10, 9, 12, ink);
      box(x, y - 9, 7, 9, "#274066");
      box(x + 1, y - 8, 5, 6, night(phase) ? "#fc95ef" : "#71efe7");
      box(x + 1, y - 7 + Math.round(2 * Math.sin(t * 3)), 5, 1, ink);
      if (act === 6) box(x + 6, y - 14, 1, 5, "#a9bad3");
    } else if (night(phase)) lantern(box, x + 3, y + 7);
    else if (phase === "dawn" || act === 5) {
      box(x - 2, y - 8, 12, 8, "#f4db95");
      for (let i = 0; i < 3; i++) box(x + i * 3, y - 7, 1, 5 - i, "#ad7b4b");
      for (const dx of [-3, 10]) box(x + dx, y - 10, 2, 12, "#903d31");
    } else if (act === 2) {
      for (let i = 0; i < 17; i++) box(x + i - 4, y - i * 0.33, 1, 3, i % 4 ? "#e4c96e" : "#6e5031");
    } else {
      box(x - 3, y - 3, 13, 6, ink);
      box(x - 2, y - 2, 11, 4, "#b47f45");
      box(x - 3, y - 3, 13, 1, "#ecc477");
      for (let i = 0; i < 5; i++) box(x + i * 2 - 1, y - 5 - i % 2, 2, 3,
        act === 1 ? "#83c278" : act === 3 ? "#f7e0a0" : "#85cfde");
    }
  }

  function lantern(b, x, y) {
    b(x - 1, y - 9, 2, 6, "#a8774a");
    b(x - 5, y - 6, 11, 13, "#32172a");
    b(x - 4, y - 5, 9, 11, "#ce5128");
    b(x - 2, y - 5, 5, 11, "#ffbd56");
    b(x, y - 4, 2, 9, "#fff6cb");
    for (let j = -4; j <= 5; j += 4) b(x - 4, y + j, 9, 1, "#793c2f");
  }

  function draw(e, ctx, box, passerby, era, ground, quiet) {
    const { act, time: t } = e;
    const active = e.state === "ready" || e.state === "done";
    const p = e.state === "adjust" ? e.needle : active ? (1 + Math.sin(t * 3)) / 2 : 0;
    const steel = act >= 6;
    const glow = active ? color : night(e.phase) ? "#c8acff" : "#ffd87a";
    const ink = "#171324", edge = steel ? "#989dc0" : "#e0af64";
    const mid = steel ? "#575576" : "#a15c32", dark = steel ? "#2a324f" : "#522839";
    const line = (x, y, X, Y, c, size = 1) => {
      const n = Math.ceil(Math.max(Math.abs(x - X), Math.abs(y - Y))) || 1;
      for (let i = 0; i <= n; i++) box(x + (X - x) * i / n, y + (Y - y) * i / n, size, size, c);
    };
    function post(x, y, w, h) {
      box(x, y, w, h, ink);
      box(x + 1, y + 1, w - 2, h - 2, mid);
      box(x + 1, y + 1, w - 2, 1, edge);
      box(x + 1, y + 2, 1, h - 3, edge);
      if (h > 6) box(x + w - 3, y + 3, 2, h - 4, dark);
    }
    ctx.save();
    ctx.translate(e.x, ground);
    ctx.fillStyle = "#09061a80";
    ctx.beginPath();
    ctx.ellipse(0, -0.5, 35, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // L'aide travaille au bord du poste, face au mécanisme. Il se baisse
    // au passage des lames, lève le bras une fois le service rendu.
    const flip = e.host.x > e.x ? 1 : -1;
    ctx.scale(flip, 1);
    ctx.save();
    ctx.translate(-24, 0);
    passerby({ kind: steel ? "commuter" : "farmer", time: t, stride: 0,
      lift: quiet ? 0 : 1, task: quiet ? (e.cheer ? "salute" : active ? "work" : "call") : null }, era);
    ctx.restore();
    ctx.translate(9, 0);

    if (act === 1) {
      // Claies de séchage, fagots et brasero à tirage réglable.
      for (const x of [-18, 12]) post(x, -43, 6, 43);
      for (let i = 0; i < 7; i++) {
        const x = i * 4 - 12;
        const h = Math.round(1.7 * Math.sin(t * 2.2 + i * 0.4));
        box(x, -42, 1, 7, "#b99150");
        for (let j = 0; j < 5; j++) box(x - j / 3 + h, -37 + j * 2, 3 + j * 0.52, 3,
          ["#7fa654", "#486e4b", "#396148", "#86b657", "#35543e"][j]);
        box(x + h, -36, 1, 7, "#c8cd71");
      }
      post(-21, -47, 42, 6);
      post(-21, -22, 42, 5);
      box(-12, -9, 24, 9, ink);
      box(-14, -10, 28, 4, "#6a4350");
      for (let i = -10; i < 11; i += 2) {
        const h = (active ? 6 : 1) + p * 3 + (active ? 3 : 1) * Math.sin(t * 9 + i * 1.65);
        box(i, -10 - h, 2, h, "#cf4424");
        box(i, -10 - h / 2, 2, h / 2, "#ffcb68");
      }
    } else if (act === 2) {
      for (const x of [-19, 14]) post(x, -47, 5, 47);
      post(-22, -49, 44, 5);
      for (let i = 0; i < 5; i++) {
        const x = -12 + 6 * i, y = -25 + i * 2;
        const shift = (active ? 2 : 0.5) * Math.sin(t * 4 + i * 0.8);
        line(x, -44, x + shift, y, edge);
        post(x + shift - 2, -40, 4, y + 40);
        box(x + shift - 1, -39, 2, y + 36, i % 2 ? "#acc270" : "#76a577");
        box(x + shift - 1, -37, 3, 1, glow);
        box(x + shift - 1, y + 1, 2, 6, "#e94846");
        line(x + shift, y + 7, x + shift * 3, y + 12, "#ffd885", 2);
      }
      post(-21, -6, 42, 6);
      const striker = -12 + 24 * p;
      line(0, -44, striker, -19, "#dfc399");
      box(striker - 3, -23, 7, 7, ink);
      box(striker - 2, -22, 5, 5, glow);
    } else if (act === 3) {
      post(-21, -10, 43, 10);
      post(-4, -26, 8, 24);
      const angle = active ? t * 1.12 : p * 2 * Math.PI;
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5 + angle, b = a + Math.PI / 5;
        const x = 18 * Math.cos(a), y = -23 + 18 * Math.sin(a);
        line(0, -23, x, y, "#af7342", 2);
        line(x, y, Math.cos(b) * 18, -23 + Math.sin(b) * 18, ink, 4);
        line(x + 1, y + 1, Math.cos(b) * 18 + 1, -22 + Math.sin(b) * 18, edge, 2);
        box(x - 2, y - 2, 5, 5, dark);
        box(x - 1, y - 1, 3, 2, edge);
      }
      post(-4, -26, 9, 9);
      if (active) for (let i = 0; i < 8; i++) {
        box(10 + Math.sin(i * 5) * 5, -12 + (t * 15 + i * 5) % 12, 2, 2, "#a9f1fb");
      }
    } else if (act === 4) {
      for (const x of [-18, 13]) post(x, -49, 5, 43);
      for (let i = 0; i < 7; i++) {
        const w = 12 + i * 1.7;
        box(-w, -54 + i, 2 * w, 2, ink);
        box(-w, -54 + i, 2 * w, 1, i % 2 ? "#5d5376" : "#9880a0");
      }
      post(-23, -47, 46, 5);
      post(-18, -39, 36, 5);
      for (let i = -6; i <= 6; i += 2) box(i, -40, 1, 7, "#d59e55");
      const y = -19 - p * 11;
      box(0, -34, 1, 34 + y, edge);
      post(-7, y, 15, 11);
      box(-6, y + 2, 13, 2, "#8bdbe9");
      for (let j = 0; j < 3; j++) {
        for (let i = -18; i <= 10; i += 9) {
          const x = i + (j % 2) * 2;
          box(x, -12 + j * 4, 9, 4, ink);
          box(x + 1, -12 + j * 4, 8, 3, j ? "#605275" : "#ae99ab");
        }
      }
    } else if (act === 5) {
      for (const x of [-17, 12]) post(x, -41, 5, 41);
      post(-20, -44, 40, 6);
      const y = -34 + 9 * p;
      post(-3, -48, 6, 48 + y + 4);
      post(-9, y, 18, 7);
      box(-8, y + 5, 16, 2, "#df3635");
      post(-20, -18, 40, 6);
      for (const j of [-7, -3, 1]) box(-16, -10 + j / 2, 30, 2, "#b99061");
      box(-13, -20, 25, 3, "#ffebbe");
      box(4, -19, 8, 14, "#f7e1b4");
      for (let y = -17; y < -10; y += 2) box(6, y, 4, 1, "#794135");
      if (active) box(6, -9, 4, 3, "#aa202b");
      line(-16, -45, 15, -45, edge, 3);
    } else if (act === 6) {
      post(-20, -34, 40, 34);
      post(-15, -45, 30, 14);
      box(-13, -43, 26, 10, ink);
      for (let x = -11; x < 12; x++) {
        const y = active ? Math.sin(x * 0.7 - t * 4) * Math.cos(x * 0.32 - t) * 3.5 : 0;
        box(x, -39 + y, 1, 2, glow);
      }
      box(-16, -29, 22, 22, ink);
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * i / 2 + (active ? t * 8 : p);
        line(-6, -19, -6 + 8 * Math.cos(a), -19 + 8 * Math.sin(a), mid, 3);
      }
      for (let i = -14; i < 5; i += 4) box(i, -29, 1, 22, edge);
      for (let i = 0; i < 5; i++) box(10, -28 + i * 4, 6, 3, i <= 4 * p ? glow : dark);
      for (let x = -20; x < 16; x += 8) line(x, -6, x + 3, -3, "#ffc673", 2);
    } else {
      post(-19, -12, 38, 12);
      post(-15, -16, 30, 6);
      for (let i = 0; i < 5; i++) box(-14 + 6 * i, -9, 4, 2, glow);
      const y = active ? -42 + Math.sin(t * 3) * 4 : -30 - p * 12;
      for (const s of [-1, 1]) {
        post(12 * s - 5, y - 3, 11, 6);
        box(12 * s - 9, y - 6, 18, 1, glow);
        box(12 * s, y - 7, 2, 4, edge);
        if (active) line(12 * s, y + 4, 7 * s, -15, "#95ffea96", 2);
      }
      post(-9, y - 7, 18, 14);
      box(-6, y - 5, 12, 9, ink);
      box(-4, y - 3, 8, 5, glow);
      box(-2 + p * 3, y - 3, 2, 5, "#fff8ff");
    }
    if (night(e.phase)) {
      if (!steel) lantern(box, 16, act === 3 ? -18 : -31);
      else {
        for (const x of [-22, 20]) {
          box(x, -23, 2, 22, ink);
          box(x - 1, -26, 4, 8, glow);
        }
      }
    }
    if (active || e.state === "adjust") {
      const count = e.cheer > 0 ? 20 : 6;
      for (let i = 0; i < count; i++) {
        const h = (i * 13 + t * 18) % 50;
        const x = Math.sin(i * 24 + t) * (8 + 0.3 * h);
        box(x, -16 - h, 1.5, 2, i % 2 ? glow : "#ffdd7a");
        if (e.cheer) box(x + 0.5, -18 - h, 0.5, 4, glow);
      }
    }
    ctx.restore();
  }

  function banner(e, ctx, ground, cam, hint, control) {
    const target = e.state === "ready" ? e.host : e;
    const start = target.x - cam;
    if (start < -12 || start > 652 || e.state === "done") return;
    const y = (target.y || ground) - (target.kind === "drone" ? 114 : target === e ? 74 : 94);
    const x = Math.max(92, Math.min(548, Math.round(start)));
    ctx.save();
    ctx.translate(start, y);
    const accent = e.shift === "night" ? "#d7afff" : "#ffe097";
    ctx.fillStyle = "#110e21";
    ctx.fillRect(-6, -7, 13, 14);
    ctx.fillStyle = e.state === "ready" ? color : accent;
    ctx.fillRect(-1, -5, 3, 6);
    ctx.fillRect(-1, 3, 3, 2);
    if (hint && target === e) {
      ctx.translate(x - start, -31);
      ctx.fillStyle = "#111228f5";
      ctx.fillRect(-91, -15, 182, 36);
      ctx.fillStyle = accent;
      ctx.textAlign = "center";
      ctx.font = "bold 10px monospace";
      ctx.fillText(work[e.act][0].toUpperCase(), 0, -3);
      ctx.fillStyle = "#fff6e2";
      ctx.fillText(control(prompt(e)), 0, 12, 174);
      if (e.state === "adjust") {
        ctx.fillStyle = "#17132a";
        ctx.fillRect(-91, -34, 182, 19);
        ctx.fillStyle = "#635675";
        ctx.fillRect(-77, -28, 154, 7);
        const l = Math.max(0, e.goal - e.tolerance);
        const r = Math.min(1, e.goal + e.tolerance);
        ctx.fillStyle = color;
        ctx.fillRect(-77 + l * 154, -31, (r - l) * 154, 13);
        ctx.fillStyle = "#306c67";
        ctx.fillRect(-75 + l * 154, -29, (r - l) * 154 - 4, 9);
        ctx.fillStyle = "#ffda84";
        ctx.fillRect(-79 + e.needle * 154, -33, 5, 17);
      }
    }
    ctx.restore();
  }

  window.KageDailyLife = Object.freeze({ create, tick, prompt, help, settle, carry, draw, banner });
})();
