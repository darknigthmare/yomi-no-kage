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

  // Préparer des impacts dans le monde, en tenant compte des toits et
  // passerelles réellement accessibles. Aucun tirage dans le RNG du jeu.
  function drainage(area, ground, leak) {
    const drops = [];
    const step = leak ? 183 : 12;
    for (let i = 0; i * step < area.width; i++) {
      const x = Math.floor((i + 0.1 + 0.8 * fract(i * 0.75488)) * step);
      let y = ground;
      for (const p of area.platforms) {
        if (p.y < y && x >= p.x && x < p.x + p.w) y = p.y;
      }
      // Une rafale ne doit pas faire passer une goutte à travers le bord
      // d'un toit plus haut avant son point d'impact.
      let maxSlope = leak ? 0 : 0.2;
      for (const p of area.platforms) {
        if (p.y < y && p.x > x) maxSlope = Math.min(maxSlope, (p.x - x - 1) / (y - p.y));
      }
      drops.push({ x, y, maxSlope, phase: fract(i * 0.618), speed: 0.78 + fract(i * 0.399) * 0.48 });
    }
    return drops;
  }

  function create(area, ground, width, roomCue) {
    const kind = area?.scenery?.weather;
    const wet = kind === "rain" || kind === "storm";
    const leak = kind === "leak";
    const [light, tint, cue] = palettes[kind] || [];
    const sound = roomCue || cue;
    const seed = area?.campaignRouteIndex || 0;
    const storm = kind === "storm";
    const exterior = (!area?.scenery?.panorama || area.scenery.panorama === "clinic") && !roomCue;
    const drops = wet || leak ? drainage(area, ground, leak) : [];
    const period = 16 + (seed % 5) * 2.3;
    const strike = 5 + (seed % 4) * 1.15;
    const echo = strike + 0.85 + (seed % 3) * 0.32;
    const breeze = exterior && !wet ? 1 : 0;
    const pools = wet ? area.props.filter(p => /lantern|lanterne|vending|torii|generator|neon/.test(p.file)) : [];
    const signals = [];
    let time = 0, cycle = 0, gust = 0, intensity = 0, wind = 0;
    let nextCue = wet ? 0.3 : 1.4 + (seed % 5) * 0.27;
    let beat = 0;

    function advance(dt, play) {
      const previous = cycle;
      time += dt;
      cycle = time % period;
      gust = pulse((cycle - strike) / 3.8);
      intensity = 0.46 + 0.22 * Math.sin(time * 0.87 + seed) + 0.32 * gust;
      // Déplacement continu même au raccord de la période.
      wind = 7 * time + 8 * Math.sin(time * 0.63) + 57 * pulse((cycle - strike - 1.7) / 3.8);
      if (storm && previous < echo && cycle >= echo) play("thunder", 0.78);
      if (exterior && previous < strike - 2 && cycle >= strike - 2) {
        play("gust", wet ? 0.45 : 0.65);
      }
      if (time >= nextCue && sound) {
        if (sound !== "gust" || !exterior) {
          play(sound, wet ? 0.36 + intensity * 0.55 : roomCue ? 0.35 : 0.48);
        }
        nextCue = time + (wet ? 1.8 : 4.8 + 4.6 * fract(++beat * 0.618 + seed * 0.31));
      }
      while (signals.length && time - signals[0].start > 0.9) signals.shift();
    }

    // Décalage de caméra propre à chaque profondeur. Les rafales couchent
    // les feuilles et allongent les traînées, sans accélérer le temps de jeu.
    function drift(ctx, cam, near) {
      const rain = wet;
      const lift = kind === "embers" || kind === "spores" || kind === "sparks";
      const luminous = lift || kind === "motes";
      const count = rain ? (near ? 42 : 82) : near ? 12 : 28;
      const offset = near ? 127 : 0;
      const velocity = rain ? 284 : kind === "data" ? 47 : kind === "snow" ? 29 : kind === "leaves" ? 26 : lift ? 21 : 9;
      for (let i = offset; i < offset + count; i++) {
        const z = (near ? 1.02 : 0.46) + fract(i * 0.4521) * 0.37;
        const wave = Math.sin(i + time * (0.75 + z));
        const dx = rain ? -52 * time - wind : breeze * wind * 1.8 + wave * 6;
        const x = Math.floor(wrap(211 * i - cam * z + (kind === "data" ? 0 : dx * z), width + 24)) - 12;
        const f = fract(i * 0.4409 + velocity * z * time / (ground + 24));
        const y = Math.floor((lift ? 1 - f : f) * (ground + 24) - 12);
        const fade = Math.min(1, f * 13, (1 - f) * 13);
        const size = near ? 2 : 1;
        ctx.globalAlpha = fade * (near ? 0.72 : 0.5) * (0.73 + wave * 0.24);
        ctx.fillStyle = i % 3 ? light : tint;
        if (rain) {
          ctx.globalAlpha *= (0.48 + intensity * 0.45);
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
      if (!storm || !alpha) return;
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
        const glow = pulse((cycle - strike) / 0.62);
        if (glow > 0) {
          ctx.fillStyle = "#b5d6ff";
          for (let row = 0; row < 18; row++) {
            ctx.globalAlpha = (1 - row / 18) * 0.21 * glow;
            ctx.fillRect(0, row * 11, width, 11);
          }
        }
      }
      if (!leak) drift(ctx, cam, false);
      ctx.restore();
    }

    function splashes(ctx, cam) {
      // Reflets fragmentés sur le bord supérieur de la route, sous la
      // source lumineuse. Ils restent ancrés lors des demi-tours.
      for (const prop of pools) {
        const center = Math.round(prop.x + prop.width * 0.5 - cam);
        if (center < -45 || center > width + 45) continue;
        ctx.fillStyle = prop.file.includes("torii") ? "#ec73bd"
          : prop.file.includes("vending") ? "#75e9ff" : "#ffd498";
        for (let n = 0; n < 8; n++) {
          const flicker = Math.sin(n + time * 5 + prop.x);
          const x = center + Math.floor(n * 8 - 30 + 2 * flicker);
          ctx.globalAlpha = 0.25 + 0.18 * flicker;
          ctx.fillRect(x, ground + (n % 3), 5 + (n % 4), 1);
        }
      }
      // Le point d'impact devient le centre du cercle à la surface de l'eau.
      for (const drop of drops) {
        const x = drop.x - cam;
        if (x < -38 || x > width + 16) continue;
        const { y, speed, phase } = drop;
        const t = fract(time * speed * (leak ? 0.48 : 1.25) + phase);
        ctx.fillStyle = light;
        ctx.globalAlpha = leak ? 0.62 : 0.18 + intensity * 0.42;
        if (t < 0.67) {
          const progress = t / 0.67;
          const h = Math.round((y - (leak ? 26 : 72)) * (1 - (leak ? progress ** 2 : progress)));
          const u = x + Math.round(h * Math.min(drop.maxSlope, 0.12 + gust * 0.08));
          const len = leak ? 1 + Math.round(progress * 6) : 5;
          ctx.fillRect(u, y - h - len, 1, len);
          if (leak) ctx.fillRect(u - 1, y - h - 2, 2, 2);
        } else {
          const age = (t - 0.67) / 0.33;
          const radius = 1 + Math.round(age * 7);
          const height = Math.round(14 * age * (1 - age));
          ctx.globalAlpha *= (1 - age);
          ctx.fillRect(x - radius, y - height, 1, 1);
          ctx.fillRect(x + radius, y - height, 1, 1);
          ctx.fillRect(x - radius, y, radius * 2, 1);
        }
      }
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
          const color = wet ? light : "#d5bba0";
          if (wet || kind === "landing") ripple(ctx, x, y, t, 5 + power * 19, color);
          ctx.fillStyle = color;
          ctx.globalAlpha = (wet ? 0.78 : 0.47) * (1 - t);
          for (let i = 0; i < power * 8; i++) {
            const u = Math.round((i % 2 ? 1 : -1) * (2 + (5 + i * 2) * t));
            const h = Math.round((wet ? t * (1 - t) * 4 : t) * (4 + (i * 3) % 8) * power);
            ctx.fillRect(x + u, y - h - 1, wet ? 1 : 3, 1 + Number(wet));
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

    function front(ctx, cam) {
      ctx.save();
      if (drops.length) splashes(ctx, cam);
      if (!leak) drift(ctx, cam, true);
      effects(ctx, cam);
      ctx.restore();
    }

    return { advance, lightning, rear, front, signal, wet };
  }

  host.KageAtmosphere = { create };
})(typeof window !== "undefined" ? window : module.exports);
