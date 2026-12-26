/*
 * Finition de l'image, facultative. Le jeu dessine sa scène sur Canvas,
 * puis cette passe WebGL2 la relit et l'éclaire comme un volume :
 *
 * - normales tirées du relief peint et du contour des silhouettes ;
 * - occlusion ambiante, ombres directionnelles douces ;
 * - reflet de Fresnel, diffusion sous la peau et les feuilles ;
 * - brouillard volumétrique, caustiques et réflexion plane sur les sols ;
 * - débordement des seules matières lumineuses, puis courbe ACES.
 *
 * Sans carte graphique, create() renvoie null et l'image reste inchangée.
 */
(function (host) {
  "use strict";

  const W = 640, H = 360;
  const TIERS = { high: { fog: 14, scale: 1 }, medium: { fog: 7, scale: 0.5 } };
  const MAX_ACTORS = 8, MAX_LAMPS = 8, MAX_POOLS = 4;

  // Fonctions communes aux deux perspectives. Les couleurs sont converties
  // en lumière linéaire à la lecture, la courbe finale fait le retour.
  const COMMON = `#version 300 es
    precision highp float;
    uniform sampler2D scene, matte, light;
    uniform float time, fogDensity, still;
    uniform int steps;
    uniform vec3 fogTint;
    uniform vec2 target;
    out vec4 color;

    vec3 linear(vec3 c) { return c * (c * (c * 0.305306 + 0.682171) + 0.012523); }
    float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
        mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.03 + 7.1) * 0.3 + noise(p * 4.1 + 3.7) * 0.15; }
    vec3 pixel(vec2 p) { return texture(scene, p / vec2(${W}.0, ${H}.0)).rgb; }
    // Moitié haute : personnages. Moitié basse : objets en 2D, mains en FPS.
    float solid(vec2 p, float layer) {
      p.y = clamp(p.y, 0.5, ${H}.0 - 0.5);
      return texture(matte, vec2(p.x / ${W}.0, (p.y / ${H}.0 + layer) * 0.5)).a;
    }
    // Relief d'un matériau peint : ses creux sont sombres, ses arêtes claires.
    vec2 relief(vec2 p, float r) {
      return vec2(luma(pixel(p - vec2(r, 0))) - luma(pixel(p + vec2(r, 0))),
        luma(pixel(p - vec2(0, r))) - luma(pixel(p + vec2(0, r))));
    }
    // Pente vers l'extérieur d'une silhouette, comme un corps arrondi.
    vec2 bevel(vec2 p, float r, float layer) {
      vec2 g = vec2(0.0);
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785398;
        vec2 d = vec2(cos(a), sin(a));
        g += d * (1.0 - solid(p + d * r, layer));
        g += d * 0.5 * (1.0 - solid(p + d * r * 0.5, layer));
      }
      return g * 0.3;
    }
    float fresnel(float cosine) { return 0.04 + 0.96 * pow(clamp(1.0 - cosine, 0.0, 1.0), 5.0); }
    // Peau, chair et tissu clair laissent passer un peu de lumière rouge.
    float skin(vec3 c) {
      return smoothstep(0.06, 0.2, c.r - c.b) * smoothstep(0.02, 0.1, c.r - c.g)
        * smoothstep(0.25, 0.5, c.r) * smoothstep(0.55, 0.3, (c.r - c.b) / max(c.r, 0.01) - 0.25);
    }
    // Fronts d'onde repliés à la surface de l'eau.
    float caustic(vec2 p) {
      vec2 q = p;
      float sum = 0.0;
      for (int i = 1; i < 4; i++) {
        float t = time * (0.55 + 0.13 * float(i));
        q = p + vec2(cos(t - q.x) + sin(t + q.y), sin(t - q.y) + cos(t + q.x));
        sum += 1.0 / length(vec2(p.x / (sin(q.x + t) * 170.0), p.y / (cos(q.y + t) * 170.0)));
      }
      return clamp(pow(abs(1.17 - pow(abs(sum / 420.0 + 0.0), 1.4)), 8.0) * 0.3, 0.0, 1.0);
    }`;

  const SIDE = `${COMMON}
    uniform vec2 sun;
    uniform vec3 sunTint;
    uniform float cam, lightX, ground, outdoor, wet;
    uniform vec3 pools[${MAX_POOLS}];
    uniform int poolCount;

    // La carte de lumière contient L / (1 + L).
    vec3 radiance(vec2 p) {
      vec3 s = texture(light, vec2((p.x - lightX) / 768.0, p.y / 384.0)).rgb;
      return s / max(1.0 - s, 0.08);
    }

    void main() {
      vec2 p = vec2(gl_FragCoord.x, target.y - gl_FragCoord.y) * ${W}.0 / target.x;
      vec3 raw = pixel(p);
      float body = solid(p, 0.0), object = solid(p, 1.0) * (1.0 - body);
      float near = max(body, object);
      vec3 lit = linear(raw);

      vec3 here = radiance(p);
      float power = luma(here);
      vec2 slope = vec2(luma(radiance(p + vec2(9, 0))) - luma(radiance(p - vec2(9, 0))),
        luma(radiance(p + vec2(0, 9))) - luma(radiance(p - vec2(0, 9))));
      vec2 toward = slope / (0.02 + length(slope));
      vec2 toSun = normalize(sun - p);

      // Carte de normales : relief fin partout, arrondi sur les silhouettes.
      vec2 fine = relief(p, 1.0) * 1.3 + relief(p, 2.5) * 0.7;
      vec2 round_ = body > 0.5 ? bevel(p, 6.0, 0.0) : object > 0.5 ? bevel(p, 4.0, 1.0) * 0.55 : vec2(0.0);
      vec3 n = normalize(vec3(fine * (0.55 + 0.6 * near) + round_, 0.75));
      float lamp = dot(n.xy, toward) * smoothstep(0.0, 0.5, length(slope) * 4.0);
      float day = dot(n.xy, toSun) * outdoor;
      // Une flamme ou une lanterne éclaire : le relief ne doit pas l'assombrir.
      float emits = smoothstep(0.6, 0.95, max(raw.r, max(raw.g, raw.b))) * smoothstep(0.25, 0.6, max(raw.r, max(raw.g, raw.b)) - min(raw.r, min(raw.g, raw.b)));
      float relit = max(0.5, 1.0 + 1.5 * lamp * min(power, 1.5) + 0.85 * day * (0.35 + 0.65 * near));
      lit *= mix(relit, 1.0, emits);

      // Éclat étroit, plus fort sur les matières sombres laquées et mouillées.
      vec3 half_ = normalize(vec3(toward * 0.9, 1.0));
      float shine = pow(max(dot(n, half_), 0.0), 26.0) - pow(max(half_.z, 0.0), 26.0);
      float smooth_ = near * (0.35 + 0.65 * smoothstep(0.35, 0.05, luma(raw))) + wet * 0.3;
      lit += here * max(shine, 0.0) * smooth_ * 0.4;

      // Occlusion ambiante autour des corps et au contact du sol.
      float around = 0.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785398 + 0.39;
        vec2 d = vec2(cos(a), sin(a) - 0.25);
        around += solid(p + d * 5.0, 0.0) * 0.6 + solid(p + d * 9.0, 0.0) * 0.4;
        around += (solid(p + d * 6.0, 1.0) * 0.55) * (1.0 - near);
      }
      lit *= 1.0 - 0.42 * (around / 8.0) * (1.0 - body) * step(p.y, ground + 6.0);

      // Ombre directionnelle : la pénombre s'élargit avec la distance.
      if (outdoor > 0.02 && p.y < ground + 1.0) {
        float shadow = 0.0, total = 0.0;
        for (int i = 1; i <= 9; i++) {
          float t = float(i) * 3.2;
          vec2 q = p + toSun * t;
          vec2 side = vec2(-toSun.y, toSun.x) * t * 0.16;
          float w = 1.0 - float(i) / 11.0;
          shadow += w * (solid(q, 0.0) + solid(q + side, 0.0) + solid(q - side, 0.0)) / 3.0 * (1.0 - body);
          shadow += w * 0.7 * (solid(q, 1.0) + solid(q + side, 1.0)) * 0.5 * (1.0 - near);
          total += w;
        }
        lit *= 1.0 - 0.5 * outdoor * smoothstep(0.0, 0.8, shadow / total * 1.6);
      }

      // Fresnel : le bord d'un corps renvoie la lumière située derrière lui.
      float edge = pow(clamp(length(round_) * 0.8, 0.0, 1.0), 2.2) * near;
      vec2 out_ = round_ / max(length(round_), 0.001);
      vec3 behind = radiance(p + out_ * 16.0);
      float facing = 0.35 + 0.65 * max(dot(out_, toward), 0.0);
      lit += edge * behind * facing * (0.06 + 0.2 * body) * (0.45 + lit * 3.0);
      lit += edge * sunTint * outdoor * max(dot(out_, toSun), 0.0) * (0.1 + lit * 1.4) * (0.4 + 0.6 * body);

      // Diffusion sous la surface : chair des corps, feuillage à contre-jour.
      float flesh = skin(raw) * body;
      lit += flesh * vec3(0.5, 0.13, 0.05) * (behind * 0.12 + sunTint * outdoor * 0.16) * (0.35 + 0.65 * edge + 0.3 * max(-lamp, 0.0));
      float leaf = smoothstep(0.02, 0.12, raw.g - max(raw.r, raw.b)) * smoothstep(0.7, 0.2, raw.g);
      lit += leaf * lit * vec3(0.9, 1.3, 0.3) * outdoor * sunTint * smoothstep(230.0, 20.0, distance(p, sun)) * 1.4;

      // Caustiques projetées au-dessus et dans les nappes d'eau.
      for (int i = 0; i < poolCount; i++) {
        vec3 pool = pools[i];
        float dx = abs(p.x - pool.x) / pool.y;
        float up = ground - p.y;
        float inside = step(-16.0, up) * step(up, -1.0) * step(dx, sqrt(max(0.0, 1.0 - pow((-up - 8.0) / 8.0, 2.0))));
        float above = step(-1.0, up) * exp(-max(up, 0.0) * 0.035) * smoothstep(1.15, 0.7, dx);
        if (inside + above < 0.01) continue;
        vec2 q = vec2(p.x + cam, up * (inside > 0.5 ? 3.0 : 1.0)) * 0.11;
        float c = caustic(q);
        vec3 glow = here * 0.8 + sunTint * outdoor + 0.12;
        lit += c * glow * pool.z * (above * (0.07 + 0.13 * near) * (0.25 + lit * 3.0) + inside * 0.07);
        // Réflexion plane affinée par l'angle : plus vive au bord lointain.
        if (inside > 0.5) {
          float row = -up;
          float ripple = still > 0.5 ? 0.0 : (noise(vec2((p.x + cam) * 0.13, row * 0.6 - time * 1.4)) - 0.5) * (2.0 + row * 0.5);
          vec2 m = vec2(p.x + ripple, ground - row * 3.2);
          float grazing = fresnel(0.12 + row * 0.035);
          lit = mix(lit, linear(pixel(m)) * vec3(0.75, 0.88, 1.0), clamp(grazing * 0.85, 0.0, 0.6) * pool.z);
        }
      }

      // Brouillard bas : densité animée, éclairée par la lumière locale.
      float low = smoothstep(150.0, ground, p.y) * (1.0 - smoothstep(ground, ground + 24.0, p.y));
      float drift = still > 0.5 ? 0.0 : time;
      vec3 air = vec3(0.0);
      float trans = 1.0;
      for (int i = 0; i < steps; i++) {
        float z = (float(i) + 0.5) / float(steps);
        // Les tranches proches défilent plus vite que les lointaines.
        vec2 q = vec2(p.x + cam * (0.35 + 0.65 * z) - drift * (4.0 + 6.0 * z), p.y * 2.1 + z * 90.0) * 0.018;
        float d = smoothstep(0.38, 0.85, fbm(q)) * low * fogDensity * (1.0 - near * z * 0.8) / float(steps);
        vec2 jitter = vec2(z - 0.5, 0.0) * 22.0;
        air += trans * d * (radiance(p + jitter) * 0.6 + fogTint);
        trans *= 1.0 - d;
      }
      lit = lit * trans + air;
      color = vec4(max(lit, 0.0), 1.0);
    }`;

  const FPS = `${COMMON}
    uniform sampler2D depths;
    uniform vec4 eye;      // x, y, cos, sin
    uniform vec2 room;
    uniform float plane, gloss, wet, exposure;
    uniform vec3 carried;
    uniform vec4 lamps[${MAX_LAMPS}];
    uniform vec3 lampTints[${MAX_LAMPS}];
    uniform int lampCount, actorCount;
    uniform vec4 actors[${MAX_ACTORS}]; // gauche, droite, profondeur, sol

    float wallAt(float x) { return texelFetch(depths, ivec2(clamp(x * 0.5, 0.0, 319.0), 0), 0).r; }
    vec3 radiance(vec2 q) { return texture(light, q / room).rgb; }
    vec3 place(float x, float v, float d) {
      float s = (x * 2.0 / ${W}.0 - 1.0) * plane * d;
      return vec3(eye.x + eye.z * d - eye.w * s, eye.y + eye.w * d + eye.z * s, 0.5 - v * d);
    }
    float cover(vec2 p, float limit) {
      float d = 1e3;
      if (solid(p, 0.0) > 0.6) for (int i = 0; i < actorCount; i++) {
        vec4 a = actors[i];
        if (p.x >= a.x && p.x <= a.y && a.z < limit + 0.02) d = min(d, a.z);
      }
      return d;
    }
    float roomDepth(vec2 p) {
      float v = p.y / ${H}.0 - 0.5;
      return min(wallAt(p.x), 0.5 / max(abs(v), 1e-4));
    }

    void main() {
      vec2 p = vec2(gl_FragCoord.x, target.y - gl_FragCoord.y) * ${W}.0 / target.x;
      vec3 raw = pixel(p);
      vec3 lit = linear(raw);
      float v = p.y / ${H}.0 - 0.5;
      float wall = wallAt(p.x), flat_ = 0.5 / max(abs(v), 1e-4);
      float d = min(wall, flat_);
      float hands = solid(p, 1.0);
      float actor = cover(p, wall);
      bool isActor = actor < 100.0 && hands < 0.5, isHand = hands >= 0.5;
      if (isActor) d = actor;
      if (isHand) d = 0.45;
      vec3 at = place(p.x, v, d);
      vec3 viewDir = normalize(vec3(eye.xy, 0.5) - at);
      vec3 rightDir = vec3(-eye.w, eye.z, 0.0), forward = vec3(eye.z, eye.w, 0.0);

      vec3 n;
      vec2 round_ = vec2(0.0);
      bool floor_ = false;
      if (isActor || isHand) {
        float layer = isHand ? 1.0 : 0.0;
        round_ = bevel(p, isHand ? 11.0 : clamp(26.0 / d, 3.0, 15.0), layer);
        n = normalize(-forward * 0.8 + rightDir * round_.x - vec3(0, 0, 1) * round_.y);
      } else if (flat_ < wall) {
        floor_ = v > 0.0;
        n = vec3(0.0, 0.0, floor_ ? 1.0 : -1.0);
      } else {
        // Un mur suit toujours un axe de la grille.
        vec3 a = place(p.x - 2.0, 0.0, wallAt(p.x - 2.0)), b = place(p.x + 2.0, 0.0, wallAt(p.x + 2.0));
        vec2 t = abs(b.xy - a.xy);
        n = t.x > t.y ? vec3(0.0, sign(eye.y - at.y), 0.0) : vec3(sign(eye.x - at.x), 0.0, 0.0);
      }

      // Relief du matériau dans les axes de sa surface, atténué au loin.
      vec2 fine = relief(p, clamp(1.6 / d, 0.75, 2.0)) * 1.6 + relief(p, clamp(4.0 / d, 1.0, 5.0)) * 0.9;
      vec3 across = isActor || isHand || abs(n.z) > 0.5 ? rightDir : normalize(cross(vec3(0, 0, 1), n));
      if (dot(across, rightDir) < 0.0) across = -across;
      vec3 up = abs(n.z) > 0.5 ? forward : vec3(0, 0, 1);
      float detail = 0.95 / (1.0 + d * 0.22);
      vec3 bump = normalize(n + (across * fine.x - up * fine.y) * detail);

      vec3 base = radiance(at.xy);
      float e = 0.22;
      vec2 grad = vec2(luma(radiance(at.xy + vec2(e, 0))) - luma(radiance(at.xy - vec2(e, 0))),
        luma(radiance(at.xy + vec2(0, e))) - luma(radiance(at.xy - vec2(0, e))));
      vec3 toward = normalize(vec3(grad * 1.7, 0.55));
      // Le décor porte déjà l'éclairage calculé. La normale ne change que
      // l'écart à sa surface plane ; un personnage, lui, reçoit tout.
      lit *= clamp(1.0 + 1.15 * (dot(bump, toward) - dot(n, toward)) * min(luma(base) * 1.6, 1.3)
        + 0.5 * (dot(bump, viewDir) - dot(n, viewDir)), 0.25, 2.2);
      if (isActor) {
        vec3 fall = clamp(base * exposure + carried / (1.0 + d * d * 0.55), 0.0, 1.8);
        lit *= mix(vec3(0.4), vec3(1.12), fall) * (0.72 + 0.5 * max(dot(bump, toward), 0.0));
        lit *= mix(1.0, 0.86, smoothstep(2.0, 8.0, d));
      } else if (isHand) {
        lit *= mix(vec3(0.62), vec3(1.12), clamp(base * exposure + 0.25, 0.0, 1.0)) * (0.8 + 0.35 * max(dot(bump, toward), 0.0));
      } else {
        // Grain procédural : la texture agrandie garde du détail de près.
        vec2 q = abs(n.z) > 0.5 ? at.xy : vec2(dot(at.xy, across.xy), at.z);
        float grain = fbm(q * 34.0) - 0.5 + (noise(q * 170.0) - 0.5) * 0.45 * smoothstep(2.0, 0.6, d);
        lit *= 1.0 + grain * 0.3 * smoothstep(5.0, 1.0, d);
      }

      // Reflets de chaque lampe, avec Fresnel de Schlick.
      float rough = isHand || isActor ? 24.0 : mix(16.0, 70.0, gloss * 2.0);
      float gleam = isHand ? 0.55 * smoothstep(0.4, 0.05, luma(raw)) + 0.12 : isActor ? 0.16 : floor_ ? 0.1 + gloss * 1.7 : 0.1 + gloss * 0.5;
      vec3 spec = vec3(0.0);
      for (int i = 0; i < lampCount; i++) {
        vec3 l = lamps[i].xyz - at;
        float dist2 = dot(l, l);
        l /= sqrt(dist2);
        vec3 h = normalize(l + viewDir);
        float k = pow(max(dot(bump, h), 0.0), rough) * max(dot(bump, l), 0.0);
        spec += lampTints[i] * k * lamps[i].w * (0.25 + fresnel(max(dot(viewDir, h), 0.0)) * 6.0) / (0.5 + dist2);
      }
      lit += spec * gleam * min(luma(base) * 1.5 + 0.15, 1.0);

      // Occlusion ambiante depuis les profondeurs voisines.
      if (!isHand) {
        float occ = 0.0;
        float reach = clamp(30.0 / d, 4.0, 34.0);
        float turn = hash(floor(p)) * 0.785;
        for (int i = 0; i < 10; i++) {
          float a = float(i) * 0.62832 + turn;
          float r = reach * (0.35 + 0.065 * float(i));
          vec2 q = clamp(p + vec2(cos(a), sin(a)) * r, vec2(1.0), vec2(${W - 1}.0, ${H - 1}.0));
          float other = min(roomDepth(q), cover(q, wallAt(q.x)));
          vec3 to = place(q.x, q.y / ${H}.0 - 0.5, other) - at;
          float len = length(to);
          occ += max(dot(to / max(len, 1e-3), n) - 0.12, 0.0) * smoothstep(0.75, 0.08, len);
        }
        lit *= 1.0 - clamp(occ * 0.17, 0.0, 0.62);
      }

      // Réflexion plane exacte : le rayon rebondit au sol puis touche le mur.
      if (floor_ && !isActor && !isHand) {
        float facing = clamp(viewDir.z, 0.0, 1.0);
        float mirror = clamp(gloss * 1.25 + wet * 0.2, 0.0, 0.75) * (0.18 + 0.82 * pow(1.0 - facing, 3.0));
        if (mirror > 0.01) {
          float h = (wall - d) * 0.5 / d;
          float sy = h < 1.0 ? 0.5 + (0.5 - h) / wall : 0.5 - 0.5 / (3.0 * d);
          vec2 wave = (vec2(noise(at.xy * 9.0 + time * 0.5 * (1.0 - still)), noise(at.yx * 11.0 - time * 0.4 * (1.0 - still))) - 0.5);
          vec2 q = vec2(p.x, sy * ${H}.0) + (wave * 13.0 + fine * 16.0) / d;
          vec3 seen = vec3(0.0);
          for (int i = -1; i < 2; i++) seen += linear(pixel(clamp(q + vec2(0.0, float(i) * 3.0), vec2(0.0), vec2(${W - 1}.0, ${H - 1}.0))));
          if (solid(q, 1.0) < 0.3) lit = lit * (1.0 - mirror * 0.4) + seen / 3.0 * mirror;
        }
      }

      if (isActor || isHand) {
        // Contour de Fresnel et lumière qui traverse la peau.
        float edge = pow(clamp(length(round_) * 0.75, 0.0, 1.0), 2.4);
        vec2 dir = round_ / max(length(round_), 0.001);
        vec3 back = radiance(at.xy + forward.xy * 0.6 + rightDir.xy * dir.x * 0.6);
        float top_ = 0.35 + 0.65 * max(-dir.y, 0.0);
        lit += edge * back * top_ * (isHand ? 0.05 : 0.13) * (0.35 + lit * 3.0);
        lit += skin(raw) * vec3(0.42, 0.1, 0.035) * back * (0.1 + 0.32 * edge) * 0.42;
      }

      if (wet > 0.01 && !isHand) {
        float shaft = floor_ ? 0.55 : abs(n.z) > 0.5 ? 1.0 : smoothstep(0.75, 0.0, at.z) * 0.9 + 0.15;
        vec2 q = abs(n.z) > 0.5 ? at.xy : vec2(dot(at.xy, across.xy), at.z);
        lit += caustic(q * 7.0) * wet * shaft * (base * 0.7 + carried * 0.3) * (0.05 + lit * 1.8) / (1.0 + d * 0.3);
      }

      // Brouillard volumétrique : le calcul des lampes occultées par les
      // murs est relu le long du regard, donc les faisceaux s'arrêtent aux angles.
      float far = min(d, 9.0);
      float jitter = hash(floor(p) + 0.5);
      vec3 air = vec3(0.0);
      float trans = 1.0, dt = far / float(steps);
      float drift = still > 0.5 ? 0.0 : time * 0.12;
      if (!isHand) for (int i = 0; i < steps; i++) {
        vec3 q = place(p.x, v, (float(i) + jitter) * dt);
        float mist = 0.35 + 1.3 * smoothstep(0.35, 0.8, fbm(q.xy * 1.6 + vec2(drift, q.z * 1.4 - drift * 0.6)));
        float a = 1.0 - exp(-mist * fogDensity * (0.55 + 0.9 * (1.0 - q.z)) * dt);
        air += trans * a * (radiance(q.xy) * 0.5 + fogTint);
        trans *= 1.0 - a;
      }
      lit = lit * trans + air;
      color = vec4(max(lit, 0.0), 1.0);
    }`;

  // Ne garder que l'émissif : couleur vive et saturée, ou reflet au-delà
  // du blanc. Un mur de plâtre éclairé ne déborde pas.
  const BRIGHT = `#version 300 es
    precision highp float;
    uniform sampler2D source;
    uniform vec2 texel;
    out vec4 color;
    void main() {
      vec2 uv = gl_FragCoord.xy * texel;
      vec3 sum = vec3(0.0);
      for (int i = 0; i < 4; i++) {
        vec3 c = texture(source, uv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * texel).rgb;
        float high = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b));
        float vivid = smoothstep(0.35, 0.85, (high - low) / max(high, 1e-3)) * smoothstep(0.32, 0.75, high);
        sum += min(c, 6.0) * (vivid * 0.8 + smoothstep(0.95, 1.6, high)) / (1.0 + high * 0.25);
      }
      color = vec4(sum * 0.25, 1.0);
    }`;

  const BLUR = `#version 300 es
    precision highp float;
    uniform sampler2D source;
    uniform vec2 texel;
    out vec4 color;
    void main() {
      vec2 uv = gl_FragCoord.xy * texel;
      vec3 sum = texture(source, uv).rgb * 0.2;
      for (int i = 0; i < 4; i++) {
        vec2 d = vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0);
        sum += texture(source, uv + d * texel * 0.75).rgb * 0.125;
        sum += texture(source, uv + d.yx * vec2(1.0, 0.0) * texel * 1.6).rgb * 0.0375;
        sum += texture(source, uv + d.yx * vec2(0.0, 1.0) * texel * 1.6).rgb * 0.0375;
      }
      color = vec4(sum / 1.0, 1.0);
    }`;

  const FINAL = `#version 300 es
    precision highp float;
    uniform sampler2D source, scene, bloomA, bloomB, bloomC;
    uniform float bloom, exposure, aces, reduced;
    uniform vec2 target;
    out vec4 color;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    // Courbe ACES, ajustement de Stephen Hill (matrices comprises).
    vec3 filmic(vec3 c) {
      c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
      c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
      return mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c;
    }
    vec3 encode(vec3 c) {
      c = clamp(c, 0.0, 1.0);
      return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    }
    vec3 original(vec2 uv) {
      vec3 c = texture(scene, vec2(uv.x, 1.0 - uv.y)).rgb;
      return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
    }
    void main() {
      vec2 uv = gl_FragCoord.xy / target;
      vec3 c = texture(source, uv).rgb;
      if (reduced > 0.5) {
        // Éclairage calculé en demi-définition : le rapporter aux mêmes
        // échantillons, puis l'appliquer aux pixels nets de la scène.
        vec2 size = target * 0.5, at = uv * size - 0.5, k = fract(at);
        vec2 a = (floor(at) + 0.5) / size, b = a + 1.0 / size;
        vec3 base = mix(mix(original(a), original(vec2(b.x, a.y)), k.x), mix(original(vec2(a.x, b.y)), original(b), k.x), k.y);
        c *= clamp((original(uv) + 0.004) / (base + 0.004), 0.0, 6.0);
      }
      c += (texture(bloomA, uv).rgb * 0.45 + texture(bloomB, uv).rgb * 0.35 + texture(bloomC, uv).rgb * 0.3) * bloom;
      vec3 curve = filmic(c * exposure);
      vec3 graded = mix(min(c, 1.0), curve, aces);
      // La courbe délave les teintes vives : leur rendre leur saturation.
      graded = max(vec3(0.0), mix(vec3(dot(graded, vec3(0.2126, 0.7152, 0.0722))), graded, 1.0 + 0.32 * aces));
      vec2 e = uv - 0.5;
      graded *= 1.0 - 0.28 * smoothstep(0.16, 0.52, dot(e, e));
      color = vec4(encode(graded) + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
    }`;

  function create(tierId = "high", allowSoftware = false) {
    const context = host.KageRendering?.openGl?.(W * 2, H * 2, allowSoftware);
    if (!context) return null;
    const { canvas, gl, program, texture, surface } = context;
    let lost = false, tier = TIERS[tierId] || TIERS.high;
    canvas.addEventListener("webglcontextlost", () => { lost = true; });
    let shaders;
    try {
      shaders = { side: program(SIDE), fps: program(FPS), bright: program(BRIGHT), blur: program(BLUR), final: program(FINAL) };
    } catch (error) {
      console.warn(error.message);
      return null;
    }
    gl.bindVertexArray(gl.createVertexArray());
    const inputs = { scene: texture(gl.LINEAR), matte: texture(gl.LINEAR), light: texture(gl.LINEAR), depths: texture(gl.NEAREST), room: texture(gl.LINEAR) };
    gl.bindTexture(gl.TEXTURE_2D, inputs.depths);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const lits = {};
    const litFor = scale => lits[scale] ||= surface(W * 2 * scale, H * 2 * scale);
    const glow = [1, 2, 4, 8].map(n => surface(Math.ceil(W / 2 / n), Math.ceil(H / 2 / n)));

    // Silhouettes redessinées pendant la scène. Voir solid() plus haut.
    const layer = document.createElement("canvas");
    layer.width = W;
    layer.height = H * 2;
    const pen = layer.getContext("2d");
    pen.imageSmoothingEnabled = false;
    let recording = false, side_ = false, slot = 0, bakedRoom = null;

    function upload(target, source) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, target);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    }

    function run(shader, target, textures, values) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target?.buffer || null);
      gl.viewport(0, 0, target?.width || W * 2, target?.height || H * 2);
      gl.useProgram(shader.p);
      let unit = 0;
      for (const [name, value] of Object.entries(textures)) {
        if (!shader.uniforms[name]) continue;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value);
        gl.uniform1i(shader.uniforms[name], unit++);
      }
      for (const [name, value] of Object.entries(values)) {
        const list = shader.uniforms[name + "[0]"], at = list || shader.uniforms[name];
        if (!at) continue;
        if (list) { if (value.length) gl[`uniform${value[0].length}fv`](at, value.flat()); }
        else if (Array.isArray(value)) gl[`uniform${value.length}fv`](at, value);
        else if (/Count$|^steps$/.test(name)) gl.uniform1i(at, value);
        else gl.uniform1f(at, value);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function finish(ctx, shader, textures, view) {
      recording = false;
      const lit = litFor(tier.scale);
      upload(inputs.scene, ctx.canvas);
      upload(inputs.matte, layer);
      run(shader, lit, { scene: inputs.scene, matte: inputs.matte, ...textures },
        { ...view, steps: tier.fog, target: [lit.width, lit.height] });
      let from = lit;
      glow.forEach((to, i) => {
        run(i ? shaders.blur : shaders.bright, to, { source: from.texture }, { texel: [1 / to.width, 1 / to.height] });
        from = to;
      });
      run(shaders.final, null, { source: lit.texture, scene: inputs.scene, bloomA: glow[1].texture, bloomB: glow[2].texture, bloomC: glow[3].texture },
        { bloom: view.bloom ?? 0.95, exposure: view.gain ?? 1.75, aces: 0.7, reduced: tier.scale < 1 ? 1 : 0, target: [W * 2, H * 2] });
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(canvas, 0, 0, W, H);
      ctx.restore();
      return true;
    }

    return {
      get lost() { return lost; },
      setTier(id) { tier = TIERS[id] || tier; },
      get recording() { return recording; },
      begin(side) {
        recording = true;
        side_ = side;
        slot = 0;
        pen.setTransform(1, 0, 0, 1, 0, 0);
        pen.clearRect(0, 0, W, H * 2);
      },
      // 0 : corps des personnages. 1 : objets proches ou mains. -1 : rien.
      select(next) {
        const before = slot;
        slot = next;
        return before;
      },
      // Reprend le dernier dessin avec sa transformation et son opacité.
      echo(from, method, args) {
        if (!recording || slot < 0) return;
        const m = from.getTransform();
        // L'image du jeu contient deux pixels par unité logique.
        pen.setTransform(m.a / 2, m.b / 2, m.c / 2, m.d / 2, m.e / 2, m.f / 2 + slot * H);
        pen.globalAlpha = from.globalAlpha;
        if (method === "fillRect") pen.fillStyle = "#fff";
        pen[method](...args);
        // Un objet posé devant un corps en retire la partie cachée.
        if (side_ && slot === 1) {
          pen.setTransform(m.a / 2, m.b / 2, m.c / 2, m.d / 2, m.e / 2, m.f / 2);
          pen.globalCompositeOperation = "destination-out";
          pen[method](...args);
          pen.globalCompositeOperation = "source-over";
        }
      },
      side(ctx, view) {
        if (lost) return false;
        if (view.lightmap) upload(inputs.light, view.lightmap);
        const { lightmap, ...values } = view;
        return finish(ctx, shaders.side, { light: inputs.light }, values);
      },
      fps(ctx, view) {
        if (lost) return false;
        const { depths, baked, ...values } = view;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, inputs.depths);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, depths.length, 1, 0, gl.RED, gl.FLOAT, depths);
        if (bakedRoom !== baked) {
          bakedRoom = baked;
          const texels = new Float32Array(baked.width * baked.height * 4);
          for (let i = 0, j = 0; j < baked.data.length; i += 4, j += 3) {
            texels[i] = baked.data[j];
            texels[i + 1] = baked.data[j + 1];
            texels[i + 2] = baked.data[j + 2];
          }
          gl.bindTexture(gl.TEXTURE_2D, inputs.room);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, baked.width, baked.height, 0, gl.RGBA, gl.FLOAT, texels);
        }
        return finish(ctx, shaders.fps, { light: inputs.room, depths: inputs.depths }, values);
      },
      dispose() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
    };
  }

  host.KagePostfx = { create, MAX_ACTORS, MAX_LAMPS, MAX_POOLS };
})(typeof window !== "undefined" ? window : module.exports);
