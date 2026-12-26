"use strict";

// Le vol passe derrière les arbres et les charpentes. Plus près, la caméra
// longe les branches ou les suspensions du plafond. Les deux plans restent
// derrière les appuis, les personnages et les indications de combat.
window.KageLandscape = (() => {
  const TAU = Math.PI * 2;
  const ink = "#100e1a";
  const leaves = {
    1: ["#0b1c21", "#183331", "#2b5142", "#59784e", "#acc775"],
    5: ["#19172b", "#30263c", "#523353", "#8d5684", "#d596ac"],
    6: ["#231823", "#463035", "#6f5136", "#a48448", "#e4c577"],
    2: ["#250f20", "#4d1f2c", "#822b30", "#bd4536", "#ff9348"],
  };

  function sprite(w, h, draw) {
    const sheet = document.createElement("canvas");
    sheet.width = w;
    sheet.height = h;
    const c = sheet.getContext("2d");
    function dot(color, x, y, width = 1, height = 1) {
      c.fillStyle = color;
      c.fillRect(Math.round(x), Math.round(y), width, height);
    }
    function line(color, x, y, dx, dy, size = 1) {
      const n = Math.max(1, Math.abs(dx), Math.abs(dy));
      for (let i = 0; i <= n; i++) dot(color, x + i * dx / n, y + i * dy / n, size, size);
    }
    draw(dot, line, c);
    return sheet;
  }

  function bough(kind, roll) {
    const bamboo = kind === 1, willow = kind === 6, maple = kind === 2;
    const colors = leaves[kind];
    const strand = 35 + roll(11);
    let tip = { x: 82, y: 0 };
    const sheet = sprite(164, 83, (dot, line) => {
      for (let i = 0; i < 114; i++) {
        const x = 26 + i;
        const y = Math.round(23 * Math.sin(i / 48) - 7);
        const size = 10 - Math.floor(i / 13);
        dot(ink, x, y - size, 1, size + 1);
        dot(colors[1], x, y - 2, 1, 2);
        if (i % 7) continue;
        const tip = 6 + roll(14);
        const dx = roll(37) - 18;
        line(colors[0], x, y, dx, tip, 2);
        line(colors[2], x, y, dx, tip);
        const cx = x + dx, cy = y + tip;
        if (willow || (kind === 5 && i % 3 === 0)) {
          const length = Math.min(78 - cy, strand - roll(24));
          line(colors[1], cx, cy, 0, length);
          for (let j = 0; j < length; j += willow ? 3 : 2) {
            const sign = j % 4 < 2 ? 1 : -1;
            const w = Math.ceil(5 - 4 * j / length);
            if (willow) {
              line(colors[2], cx, cy + j, w * sign, 5);
              dot(colors[3], cx + w * sign, cy + j + 5);
            } else {
              dot(colors[1], cx - w, cy + j, 2 * w + 1, 3);
              dot(colors[2 + roll(2)], cx + (sign < 0 ? -w : 0), cy + j, w, 2);
              dot(colors[4], cx + sign * w, cy + 2 + j);
            }
          }
        }
        for (let j = 0; j < (maple ? 5 : 8); j++) {
          const size = 9 + roll(bamboo ? 23 : 8);
          const angle = (j / 7 - 0.5) * 3.8 + (roll(6) - 3) * 0.08;
          const vx = Math.sin(angle), vy = Math.cos(angle);
          const shade = 1 + roll(2);
          for (let n = 0; n < size; n++) {
            const t = n / size;
            const w = Math.round(Math.sin(Math.PI * t) * (bamboo ? 1.5 : maple ? 2 : 3));
            const px = cx + vx * n, py = cy + vy * n - 14 * t * (1 - t);
            if (py + w > tip.y) tip = { x: px, y: py + w };
            dot(colors[0], px - w, py - w, 2 * w + 1, 2 * w + 1);
            dot(colors[shade], px - w, py, w + 1, w + 1);
            if (t > 0.6 && j % 2) dot(colors[shade + 1], px - w, py + w);
          }
        }
      }
    });
    sheet.tip = tip;
    return sheet;
  }

  // Papier nervuré et pampille de soie ou boîtier de signalisation. Chaque
  // tige rejoint le bord haut. Le crochet de la corde est l'axe du balancier.
  function pendant(kind, variant, link) {
    const cyber = kind === 4, metal = kind === 3 || cyber;
    const tint = cyber ? (variant ? "#fd72b3" : "#62fff7") : metal ? "#88dcff" : "#ffe097";
    const shell = cyber ? "#462049" : metal ? "#364254" : "#85272c";
    const y = link + 5;
    return sprite(38, y + 40, (dot, line) => {
      for (const x of metal ? [10, 26] : [18]) {
        dot(ink, x - 1, 0, 4, y);
        for (let i = link; i > 0; i -= 5) dot("#675463", x, i, 1, 3);
        dot(ink, x - 3, link - 3, 8, 6);
        dot(shell, x - 2, link - 1, 6, 1);
      }
      if (metal) {
        dot(ink, 1, y - 4, 36, 23);
        dot(shell, 2, y - 2, 34, 18);
        dot("#151425", 4, y, 30, 15);
        dot("#768497", 3, y - 3, 32, 1);
        for (const x of [6, 25]) {
          dot(shell, x, y + 1, 7, 12);
          dot(tint, x + 1, y + 3, 4, 7);
          dot("#fffddc", x + 1, y + 3, 2, 4);
        }
        for (let j = 0; j < 5; j++) dot("#645472", 15, y + 2 + 2 * j, 8, 1);
        dot(tint, 5, y + 16, 28, 1);
        dot(ink, 14, y + 18, 10, 3);
        return;
      }
      for (let i = 0; i < 21; i++) {
        const w = Math.round(7 + Math.sin(i * Math.PI / 20) * 4);
        dot(ink, 18 - w, y + i, 2 * w + 2);
        dot(i % 3 ? shell : "#54192b", 20 - w, y + i, 2 * w - 2);
        dot(i % 3 ? "#eb6541" : "#b8372a", 16 - w / 2, y + i, w);
        if (i > 3 && i < 16) dot(tint, 13, y + i, 2);
      }
      for (const cap of [y - 4, y + 20]) {
        dot(ink, 9, cap, 20, 5);
        dot("#84502b", 11, cap + 1, 16, 2);
        dot(tint, 14, cap + 1, 5);
      }
      line("#bc7846", 19, y + 25, 0, 6);
      dot("#edab58", 17, y + 29, 5, 3);
      dot(shell, 16, y + 32, 7, 6);
      dot("#e94e33", 18, y + 32, 2, 7);
    });
  }

  // Les ailes fléchissent d'abord à l'épaule, puis à l'extrémité.
  function bird(phase, crane) {
    return sprite(34, 30, (dot, line) => {
      const body = "#1c1c2a";
      for (const side of [-1, 1]) {
        const angle = phase + 0.31 * side;
        const elbow = -Math.cos(angle) * 6;
        const hand = -Math.cos(angle - 0.75) * 8;
        const x = 13 + side * 4;
        const plume = side === 1 ? body : "#494256";
        line(plume, 14, 14, x - 14, elbow, 3);
        line(plume, x, 14 + elbow, -6, hand, 2);
        line(plume, x + 2, 14 + elbow, -5, hand * 0.8);
      }
      line(body, 5, 17, 8, -2, 2);
      dot(body, 11, 14, 10, 4);
      if (crane) {
        line(body, 0, 19, 12, -3);
        dot("#e1cfad", 14, 14, 8, 2);
        line("#e1cfad", 20, 15, 7, -3, 2);
        dot(body, 26, 11, 4, 2);
        dot("#ef744d", 27, 10, 2);
        dot("#bfa071", 30, 12, 4);
      } else {
        dot(body, 19, 12, 4, 4);
        dot(body, 22, 14, 4);
      }
    });
  }

  function drone(phase, cyber) {
    return sprite(52, 23, (dot, line) => {
      const tint = cyber ? "#fb62ba" : "#f79555";
      line(ink, 6, 9, 20, 6, 3);
      line(ink, 45, 9, -20, 6, 3);
      for (const x of [8, 42]) {
        dot(ink, x - 4, 5, 9, 6);
        dot("#606582", x - 4, 6, 8, 1);
        const arm = Math.round(7 * Math.cos(phase));
        line("#16182a", x - arm, 3, 2 * arm, 0);
        dot(ink, x, 3, 2, 3);
        dot(tint, x - 2, 10, 5);
      }
      dot(ink, 16, 9, 20, 8);
      dot(ink, 20, 15, 12, 5);
      dot("#4f5168", 17, 10, 18, 3);
      dot("#a7a5a2", 28, 10, 7, 1);
      dot("#63e9ff", 29, 13, 6, 2);
      if (phase < 1.8) dot(tint, 22, 18, 4, 2);
    });
  }

  function create(area) {
    const { environmentIndex: kind, scenery, campaignRouteIndex: zone, cameraMinX = 0 } = area;
    const { depth, panorama } = scenery;
    const span = Math.max(0, area.width - 640 - cameraMinX);
    let seed = 1643 + 619 * zone;
    const roll = max => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor(seed * max / 4294967296);
    };
    const industrial = kind === 3 || kind === 4;
    const grove = leaves[kind] && !panorama;
    const close = 0.76 * depth, distant = (panorama ? 0.19 : 0.122) * depth;
    const sprites = Array.from({ length: 4 }, (_, i) =>
      grove ? bough(kind, roll) : pendant(kind, i % 2, 9 + roll(24)));
    const glow = !grove && sprite(62, 62, (_dot, _line, c) => {
      const halo = c.createRadialGradient(31, 31, 1, 31, 31, 31);
      const tint = industrial ? "#75e1ff" : "#ff8637";
      halo.addColorStop(0, tint + "ad");
      halo.addColorStop(1, tint + "00");
      c.fillStyle = halo;
      c.fillRect(0, 0, 62, 62);
    });
    const pendants = [];
    for (let x = 63 + roll(230); x < 820 + close * span; x += (grove ? 286 : 353) + roll(149)) {
      pendants.push({ x, sprite: sprites[roll(sprites.length)], phase: roll(100) / 16 });
    }
    // Le panorama de l'hôpital donne sur des toits à ciel ouvert.
    const ceiling = panorama && panorama !== "clinic";
    const frames = !ceiling && Array.from({ length: 12 }, (_, i) =>
      industrial ? drone(i * TAU / 12, kind === 4) : bird(i * TAU / 12, kind === 6));
    const offset = (cam, rate, still) => Math.round(
      (still ? span / 2 : Math.max(0, Math.min(span, cam - cameraMinX))) * rate);

    function far(c, cam, weather, day, still) {
      const time = still ? 0 : weather?.climate.time || 0;
      const shift = offset(cam, distant, still);
      c.save();
      if (ceiling) {
        // Au fond, les lanternes suspendues aux poutres passent derrière
        // les piliers. Les veilleuses froides du métro pulsent lentement.
        for (let x = 100 + zone * 79 % 178 - shift, n = 0; x < 680; x += 196, n++) {
          if (x < -40) continue;
          const y = 44 + (n * 61 + zone * 13) % 37;
          const pulse = 0.5 + 0.5 * Math.sin(time * 1.3 + n * 0.93);
          c.globalAlpha = 0.72;
          c.fillStyle = ink;
          c.fillRect(x - 1, 0, 2, y);
          c.fillRect(x - 11, y, 23, 7);
          c.fillRect(x - 7, y + 6, 15, 7);
          c.fillStyle = industrial ? (kind === 3 ? "#83fedd" : "#df77ff") : "#ffbc61";
          c.fillRect(x - 5, y + 6, 11, 5);
          c.globalAlpha = 0.17 + pulse * 0.13;
          for (let i = 0; i < 5; i++) {
            c.fillRect(x - 7 - 2 * i, y + 11 + i * 5, 15 + i * 4, 5);
            c.globalAlpha *= 0.68;
          }
        }
      } else {
        const cycle = 1000 + Math.ceil(distant * span);
        const pace = industrial ? 28 : kind === 6 ? 34 : 43;
        const t = (time * pace + 440 + zone * 177 % 480) % cycle;
        const base = Math.round(t) - 200 - shift;
        c.globalAlpha = industrial ? 0.83 : 0.7 + 0.21 * day.night;
        for (let i = 0; i < (industrial ? 2 : 6); i++) {
          const x = base - i * (industrial ? 78 : 26);
          if (x < -54 || x >= 640) continue;
          const y = 37 + (i % 2 ? 19 : 0) + (zone * 29 + i * 7) % 36;
          const phase = time * (industrial ? 18 : 6.8) + i * 3.77;
          const frame = frames[Math.floor(phase) % frames.length];
          c.drawImage(frame, x, y + Math.round(5 * Math.sin(time * 1.8 + i)));
        }
      }
      c.restore();
    }

    function near(c, cam, weather, day, still) {
      const time = still ? 0 : weather?.climate.time || 0;
      const shift = offset(cam, close, still);
      const wind = still ? 0 : weather?.sway || 0;
      for (const item of pendants) {
        const { sprite, phase } = item;
        const x = item.x - shift;
        if (x < -100 || x > 740) continue;
        const swing = panorama ? 0.013 : 0.026;
        const angle = still ? 0 : -wind * (grove ? 0.18 : 0.11) + swing * Math.sin(time * 1.72 + phase);
        c.save();
        c.translate(x, -6);
        c.rotate(angle);
        c.drawImage(sprite, -sprite.width / 2, 0);
        // À l'extrémité réellement dessinée, la goutte grossit puis
        // accélère vers le bas. Par temps sec une feuille tournoie.
        if (grove && !still) {
          const wet = weather?.climate.rainfall > 0.25;
          const t = (time * (wet ? 0.9 : 0.24) + phase) % 1;
          const fall = Math.max(0, t * 2 - 1);
          c.translate(sprite.tip.x - sprite.width / 2, sprite.tip.y);
          c.rotate(-angle);
          c.globalAlpha = t < 0.5 ? t * 1.8 : 0.9 * (1 - fall ** 3);
          if (wet) {
            c.fillStyle = "#bce7ec";
            c.fillRect(Math.round(9 * wind * fall), Math.round(fall * fall * 46), 2, 2 + Math.floor(4 * fall));
          } else if (t >= 0.5) {
            c.translate(fall * (wind * 39 + Math.sin(fall * TAU) * 13), 43 * fall);
            c.rotate(fall * TAU);
            c.fillStyle = leaves[kind][3];
            c.fillRect(-3, -1, 6, 2);
            c.fillStyle = leaves[kind][4];
            c.fillRect(-2, -1, 3, 1);
          }
        }
        if (!grove) {
          const y = sprite.height - (industrial ? 32 : 30);
          c.globalCompositeOperation = "lighter";
          c.globalAlpha = (panorama ? 0.6 : 0.26 + 0.6 * day.night)
            + 0.07 * Math.cos(time * 2.24 + phase);
          c.drawImage(glow, -31, y - 31);
        }
        c.restore();
      }
    }

    return { far, near };
  }
  return { create };
})();
